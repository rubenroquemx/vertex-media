"use server";

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { env } from "@/server/env";
import { prisma } from "@/server/db";
import { auditar } from "@/server/auditoria";
import { exigir, PermisoDenegado } from "@/server/permisos";
import { tokenCsrfValido } from "@/server/seguridad/csrf";
import { soloTexto } from "@/server/seguridad/limpiar";
import { invalidarPortal } from "@/server/portal/cache";
import { esquemaDocumento, marcasPendientes, textoPlano, type NodoTipTap } from "@/lib/notas/documento";

/** Guarda una página institucional o legal (14.1). No se publica mientras tenga marcas [FALTA] o [VERIFICAR]. */
export async function guardarPagina(entrada: {
  csrf: string;
  slug: string;
  titulo: string;
  cuerpo: unknown;
  publicada: boolean;
}): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  const s = await requerirSesion();
  if (!tokenCsrfValido(entrada.csrf, s.sesionId, env().SESSION_SECRET)) return { ok: false, mensaje: "Solicitud no válida. Recarga la página." };
  try {
    exigir(s.usuario.rol, "paginas.administrar");
  } catch (e) {
    return { ok: false, mensaje: e instanceof PermisoDenegado ? e.message : "Sin permiso." };
  }
  const slug = z.string().regex(/^[a-z0-9-]{1,80}$/).safeParse(entrada.slug);
  const titulo = z.string().trim().min(2).max(120).safeParse(entrada.titulo);
  const cuerpo = esquemaDocumento.safeParse(entrada.cuerpo);
  if (!slug.success) return { ok: false, mensaje: "Esa página no existe." };
  if (!titulo.success) return { ok: false, mensaje: "El título debe tener de 2 a 120 caracteres." };
  if (!cuerpo.success) {
    console.error("[paginas] texto no válido:", JSON.stringify(cuerpo.error.issues.slice(0, 3)).slice(0, 500));
    return { ok: false, mensaje: "El texto tiene un formato que no se puede guardar." };
  }
  const pagina = await prisma.page.findUnique({ where: { slug: slug.data } });
  if (!pagina) return { ok: false, mensaje: "Esa página no existe." };
  const marcas = marcasPendientes(titulo.data, textoPlano(cuerpo.data as NodoTipTap));
  if (entrada.publicada && marcas.length) {
    return { ok: false, mensaje: `No se puede publicar: faltan datos (${marcas.slice(0, 3).join(", ")}${marcas.length > 3 ? "…" : ""}).` };
  }
  await prisma.page.update({
    where: { slug: slug.data },
    data: { titulo: soloTexto(titulo.data), cuerpo: cuerpo.data as unknown as Prisma.InputJsonValue, publicada: Boolean(entrada.publicada) },
  });
  await auditar({ accion: "pagina.cambiada", userId: s.usuario.id, entidad: "Page", entidadId: pagina.id, detalles: { publicada: entrada.publicada } });
  invalidarPortal();
  return { ok: true };
}
