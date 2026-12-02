"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { env } from "@/server/env";
import { tokenCsrfValido } from "@/server/seguridad/csrf";
import { notas } from "@/server/notas";
import { ErrorNota } from "@/server/notas/servicio";
import { latido as registrarLatido } from "@/server/notas/presencia";
import { kvRedis } from "@/server/redis";
import { exigir, PermisoDenegado } from "@/server/permisos";
import { crearOReutilizarEtiqueta, nombreEtiqueta } from "@/server/etiquetas";
import { actualizarDatosMedia, esquemaDatosMediaBorrador } from "@/server/media/servicio";
import { desdeLocalCdmx } from "@/lib/fechas";
import type { PuntoChecklist } from "@/lib/notas/checklist";
import { invalidarPortal } from "@/server/portal/cache";
import { prisma } from "@/server/db";
import { buscarCanibalizacion } from "@/server/notas/seo";

/**
 * Acciones del editor de notas. Todas: sesión, token CSRF, validación con Zod y permisos
 * revisados dentro del servicio.
 */

export type Resultado<T = object> =
  | ({ ok: true } & T)
  | { ok: false; mensaje: string; conflicto?: boolean; checklist?: PuntoChecklist[] };

async function actor(csrf: unknown) {
  const s = await requerirSesion();
  if (!tokenCsrfValido(csrf, s.sesionId, env().SESSION_SECRET)) {
    throw new PermisoDenegado("Solicitud no válida. Recarga la página.");
  }
  return s;
}

function fallo(e: unknown): { ok: false; mensaje: string; conflicto?: boolean; checklist?: PuntoChecklist[] } {
  if (e instanceof ErrorNota) {
    return { ok: false, mensaje: e.message, conflicto: e.codigo === "conflicto", checklist: e.checklist };
  }
  if (e instanceof PermisoDenegado) return { ok: false, mensaje: e.message };
  if (e instanceof z.ZodError) return { ok: false, mensaje: "Hay datos no válidos en la nota. Revisa los campos." };
  console.error("[notas] error inesperado", e instanceof Error ? e.message : "");
  return { ok: false, mensaje: "No se pudo completar. Inténtalo de nuevo." };
}

const id = z.uuid();

export async function crearNota(formData: FormData) {
  const s = await actor(formData.get("csrf"));
  const nuevo = await notas.crear({ id: s.usuario.id, rol: s.usuario.rol });
  redirect(`/admin/notas/${nuevo}`);
}

const esquemaCambio = z
  .discriminatedUnion("tipo", [
    z.object({ tipo: z.literal("actualizacion") }),
    z.object({ tipo: z.literal("correccion"), texto: z.string().max(500) }),
  ])
  .optional();

export async function guardarNota(entrada: {
  csrf: string;
  id: string;
  datos: unknown;
  versionEsperada: number;
  manual: boolean;
  cambioPublicado?: unknown;
}): Promise<Resultado<{ version: number; slug: string }>> {
  try {
    const s = await actor(entrada.csrf);
    const r = await notas.guardar(
      { id: s.usuario.id, rol: s.usuario.rol },
      id.parse(entrada.id),
      entrada.datos as never,
      {
        versionEsperada: z.number().int().positive().parse(entrada.versionEsperada),
        manual: z.boolean().parse(entrada.manual),
        cambioPublicado: esquemaCambio.parse(entrada.cambioPublicado),
      },
    );
    // Solo lo que ya está en el portal invalida su caché (un borrador no cambia nada público).
    if (r.publica) invalidarPortal();
    return { ok: true, version: r.version, slug: r.slug };
  } catch (e) {
    return fallo(e);
  }
}

type Transicion = "revision" | "borrador" | "publicar" | "programar" | "retirar";

export async function cambiarEstado(entrada: {
  csrf: string;
  id: string;
  accion: Transicion;
  fecha?: string;
  motivo?: string;
}): Promise<Resultado> {
  try {
    const s = await actor(entrada.csrf);
    const quien = { id: s.usuario.id, rol: s.usuario.rol };
    const notaId = id.parse(entrada.id);
    switch (z.enum(["revision", "borrador", "publicar", "programar", "retirar"]).parse(entrada.accion)) {
      case "revision":
        await notas.enviarARevision(quien, notaId);
        break;
      case "borrador":
        await notas.devolverABorrador(quien, notaId);
        break;
      case "publicar":
        await notas.publicar(quien, notaId);
        break;
      case "programar": {
        const fecha = desdeLocalCdmx(z.string().parse(entrada.fecha));
        if (!fecha) return { ok: false, mensaje: "Elige una fecha y hora válidas." };
        await notas.programar(quien, notaId, fecha);
        break;
      }
      case "retirar":
        await notas.retirar(quien, notaId, z.string().max(500).parse(entrada.motivo ?? ""));
        break;
    }
    invalidarPortal();
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function restaurarVersion(formData: FormData) {
  const s = await actor(formData.get("csrf"));
  const notaId = id.parse(formData.get("id"));
  const numero = z.coerce.number().int().positive().parse(formData.get("numero"));
  await notas.restaurar({ id: s.usuario.id, rol: s.usuario.rol }, notaId, numero);
  invalidarPortal();
  redirect(`/admin/notas/${notaId}?v=r${numero}-${Date.now().toString(36)}`);
}

/** Latido del editor abierto: regresa quién más tiene la nota abierta. */
export async function latido(entrada: { csrf: string; id: string }): Promise<string[]> {
  const s = await actor(entrada.csrf);
  return registrarLatido(kvRedis, id.parse(entrada.id), { id: s.usuario.id, nombre: s.usuario.nombre });
}

/** Crea una etiqueta de tema desde el editor, o reutiliza la que ya tiene ese nombre (EDITOR y ADMIN). */
export async function crearEtiquetaDesdeNota(entrada: {
  csrf: string;
  nombre: string;
}): Promise<Resultado<{ etiqueta: { id: string; nombre: string; tipo: string } }>> {
  try {
    const s = await actor(entrada.csrf);
    exigir(s.usuario.rol, "etiquetas.administrar");
    const nombre = nombreEtiqueta.safeParse(entrada.nombre);
    if (!nombre.success) return { ok: false, mensaje: nombre.error.issues[0]?.message ?? "Nombre no válido." };
    const t = await crearOReutilizarEtiqueta(nombre.data, "TEMA");
    return { ok: true, etiqueta: { id: t.id, nombre: t.nombre, tipo: t.tipo } };
  } catch (e) {
    return fallo(e);
  }
}

/** Guarda el texto alternativo, el crédito y el origen de una imagen ya subida. */
export async function guardarDatosImagen(entrada: { csrf: string; id: string; datos: unknown }): Promise<Resultado> {
  try {
    const s = await actor(entrada.csrf);
    exigir(s.usuario.rol, "nota.crear");
    const datos = esquemaDatosMediaBorrador.safeParse(entrada.datos);
    if (!datos.success) return { ok: false, mensaje: datos.error.issues[0]?.message ?? "Revisa los datos de la imagen." };
    await actualizarDatosMedia(
      { id: s.usuario.id, esEditor: s.usuario.rol === "EDITOR" || s.usuario.rol === "ADMIN" },
      id.parse(entrada.id),
      datos.data,
    );
    // Solo si la foto ya está en una nota publicada cambia algo en el portal.
    const enUso = await prisma.article.count({ where: { imagenId: id.parse(entrada.id), estado: "PUBLICADA", deletedAt: null } });
    if (enUso > 0) invalidarPortal();
    return { ok: true };
  } catch (e) {
    if (e instanceof Error && !(e instanceof z.ZodError) && !(e instanceof PermisoDenegado) && !(e instanceof ErrorNota)) {
      return { ok: false, mensaje: e.message };
    }
    return fallo(e);
  }
}

/** Semáforo SEO: ¿otra nota publicada en los últimos 30 días usa la misma palabra clave? (12.1) */
export async function revisarCanibalizacion(entrada: {
  csrf: string;
  id: string;
  palabraClave: string;
}): Promise<{ titular: string; ruta: string | null } | null> {
  const s = await actor(entrada.csrf);
  exigir(s.usuario.rol, "nota.crear");
  const clave = z.string().max(120).safeParse(entrada.palabraClave);
  if (!clave.success) return null;
  return buscarCanibalizacion(prisma, id.parse(entrada.id), clave.data);
}
