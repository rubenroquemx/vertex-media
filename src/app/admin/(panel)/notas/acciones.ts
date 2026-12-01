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
import { PermisoDenegado } from "@/server/permisos";
import { desdeLocalCdmx } from "@/lib/fechas";
import type { PuntoChecklist } from "@/lib/notas/checklist";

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
    return { ok: true, ...r };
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
  redirect(`/admin/notas/${notaId}`);
}

/** Latido del editor abierto: regresa quién más tiene la nota abierta. */
export async function latido(entrada: { csrf: string; id: string }): Promise<string[]> {
  const s = await actor(entrada.csrf);
  return registrarLatido(kvRedis, id.parse(entrada.id), { id: s.usuario.id, nombre: s.usuario.nombre });
}
