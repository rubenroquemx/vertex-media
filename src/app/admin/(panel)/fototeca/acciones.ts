"use server";

import { z } from "zod";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { env } from "@/server/env";
import { tokenCsrfValido } from "@/server/seguridad/csrf";
import { exigir, PermisoDenegado } from "@/server/permisos";
import { prisma } from "@/server/db";
import { buscarFototeca, fotoPorId, guardarEtiquetasFoto, sugerenciasPorEtiquetas, type FotoFototeca } from "@/server/media/fototeca";
import { buscarEnCommons, creditoCommons, descargarDeCommons, type ImagenCommons } from "@/server/media/commons";
import { generarTarjeta } from "@/server/media/tarjeta";
import { cambiarPuntoFocal, guardarImagen } from "@/server/media/servicio";
import { ImagenRechazada } from "@/server/media/procesar";
import { datosSitio } from "@/server/portal/sitio";
import { invalidarPortal } from "@/server/portal/cache";
import { soloTexto } from "@/server/seguridad/limpiar";
import { LIMITES, revisarLimite } from "@/server/seguridad/limites";
import { almacenRedis } from "@/server/redis";

/**
 * Fototeca y "Cambiar imagen" (SPEC 12.6). Sesión, CSRF, permisos y validación en cada acción.
 * Todas las fotos nuevas (Commons, tarjeta) pasan por el mismo proceso que una subida (13.1).
 */

type R<T> = { ok: true; datos: T } | { ok: false; mensaje: string };

async function actor(csrf: unknown) {
  const s = await requerirSesion();
  if (!tokenCsrfValido(csrf, s.sesionId, env().SESSION_SECRET)) throw new PermisoDenegado("Solicitud no válida. Recarga la página.");
  exigir(s.usuario.rol, "nota.crear");
  return { ...s, esEditor: s.usuario.rol === "EDITOR" || s.usuario.rol === "ADMIN" };
}

function fallo(e: unknown): { ok: false; mensaje: string } {
  if (e instanceof PermisoDenegado || e instanceof ImagenRechazada) return { ok: false, mensaje: e.message };
  if (e instanceof z.ZodError) return { ok: false, mensaje: "Datos no válidos." };
  if (e instanceof Error && /^(La imagen|No puedes|Esa imagen|No se pudo|Dirección|Wikimedia)/.test(e.message)) return { ok: false, mensaje: e.message };
  console.error("[fototeca] error inesperado", e instanceof Error ? e.message : "");
  return { ok: false, mensaje: "No se pudo completar. Inténtalo de nuevo." };
}

async function limiteSubida(usuarioId: string) {
  if (!(await revisarLimite(almacenRedis, LIMITES.subida, `u:${usuarioId}`)).permitido) {
    throw new PermisoDenegado("Agregaste demasiadas imágenes. Espera unos minutos.");
  }
}

export async function buscarFotos(entrada: { csrf: string; q?: string; tagIds?: string[] }): Promise<R<{ sugeridas: FotoFototeca[]; fotos: FotoFototeca[] }>> {
  try {
    await actor(entrada.csrf);
    const q = z.string().max(100).optional().parse(entrada.q);
    const tagIds = z.array(z.uuid()).max(30).default([]).parse(entrada.tagIds);
    const [sugeridas, r] = await Promise.all([sugerenciasPorEtiquetas(tagIds), buscarFototeca({ q, pagina: 1 })]);
    return { ok: true, datos: { sugeridas, fotos: r.fotos.slice(0, 24) } };
  } catch (e) {
    return fallo(e);
  }
}

export async function buscarCommons(entrada: { csrf: string; q: string }): Promise<R<ImagenCommons[]>> {
  try {
    await actor(entrada.csrf);
    return { ok: true, datos: await buscarEnCommons(z.string().max(100).parse(entrada.q)) };
  } catch (e) {
    return fallo(e);
  }
}

export async function importarCommons(entrada: { csrf: string; pageid: number }): Promise<R<FotoFototeca>> {
  try {
    const s = await actor(entrada.csrf);
    await limiteSubida(s.usuario.id);
    const { info, archivo } = await descargarDeCommons(z.number().int().positive().parse(entrada.pageid));
    const media = await guardarImagen(s.usuario.id, archivo, {
      // El texto alternativo lo revisa el editor; se propone el título del archivo.
      alt: soloTexto(info.descripcion || info.titulo).slice(0, 300),
      credito: creditoCommons(info),
      origen: "COMMONS",
      licencia: info.licencia.slice(0, 200),
      urlOrigen: info.pagina,
      autor: info.autor,
    });
    return { ok: true, datos: (await fotoPorId(media.id))! };
  } catch (e) {
    return fallo(e);
  }
}

export async function crearTarjeta(entrada: { csrf: string; titular: string; cobertura: "NACIONAL" | "TABASCO" | null }): Promise<R<FotoFototeca>> {
  try {
    const s = await actor(entrada.csrf);
    await limiteSubida(s.usuario.id);
    const titular = soloTexto(z.string().trim().min(5, "Escribe el titular primero.").max(200).parse(entrada.titular));
    const cobertura = z.enum(["NACIONAL", "TABASCO"]).nullable().parse(entrada.cobertura);
    const sitio = await datosSitio();
    const png = await generarTarjeta({ titular, cobertura, medio: sitio.nombre });
    const media = await guardarImagen(s.usuario.id, png, {
      alt: `Tarjeta con el titular: ${titular}`.slice(0, 300),
      credito: sitio.nombre,
      origen: "TARJETA",
    });
    return { ok: true, datos: (await fotoPorId(media.id))! };
  } catch (e) {
    return fallo(e);
  }
}

/** Si la foto está en una nota publicada, el portal debe ver el cambio. */
async function invalidarSiPublica(id: string) {
  if (await prisma.article.count({ where: { imagenId: id, estado: "PUBLICADA", deletedAt: null } })) invalidarPortal();
}

export async function guardarPuntoFocal(entrada: { csrf: string; id: string; x: number; y: number }): Promise<R<null>> {
  try {
    const s = await actor(entrada.csrf);
    const id = z.uuid().parse(entrada.id);
    const p = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).parse(entrada);
    await cambiarPuntoFocal({ id: s.usuario.id, esEditor: s.esEditor }, id, p);
    await invalidarSiPublica(id);
    return { ok: true, datos: null };
  } catch (e) {
    return fallo(e);
  }
}

export async function guardarEtiquetas(entrada: { csrf: string; id: string; tagIds: string[] }): Promise<R<null>> {
  try {
    const s = await actor(entrada.csrf);
    await guardarEtiquetasFoto({ id: s.usuario.id, esEditor: s.esEditor }, z.uuid().parse(entrada.id), z.array(z.uuid()).max(30).parse(entrada.tagIds));
    return { ok: true, datos: null };
  } catch (e) {
    return fallo(e);
  }
}
