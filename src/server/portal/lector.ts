import "server-only";
import { createHmac } from "node:crypto";
import { env } from "@/server/env";
import { almacenRedis } from "@/server/redis";
import { revisarLimite, type ReglaLimite } from "@/server/seguridad/limites";

/**
 * Identificar al lector sin datos personales (SPEC 12.5 y 13): una huella con HMAC de la IP y el navegador que
 * cambia cada día y no se puede revertir. Sirve para límites de solicitudes y voto único; nunca se guarda la IP.
 */

export function ipDe(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

export function huellaLector(h: Headers, proposito: string, dia = new Date().toISOString().slice(0, 10)): string {
  return createHmac("sha256", env().SESSION_SECRET)
    .update(`${proposito}|${dia}|${ipDe(h)}|${h.get("user-agent") ?? ""}`)
    .digest("hex")
    .slice(0, 32);
}

/** true si el lector todavía puede hacer esta acción. Si Redis falla, se permite (no se bloquea al lector). */
export async function dentroDelLimite(h: Headers, regla: ReglaLimite): Promise<boolean> {
  try {
    return (await revisarLimite(almacenRedis, regla, huellaLector(h, `limite:${regla.nombre}`))).permitido;
  } catch {
    return true;
  }
}

/** Las peticiones del portal que cambian datos solo se aceptan desde el propio sitio (CSRF, 13.1). */
export function mismoOrigen(request: Request): boolean {
  const origen = request.headers.get("origin");
  if (!origen) return false;
  try {
    return new URL(origen).host === new URL(request.url).host || new URL(origen).origin === new URL(env().SITE_URL).origin;
  } catch {
    return false;
  }
}
