import { createHmac } from "node:crypto";
import { igualesSeguro } from "@/server/crypto/tokens";

/**
 * CSRF (13.1): dos capas.
 * 1. Origen: toda acción que modifica datos debe venir del mismo sitio (SITE_URL).
 * 2. Token en los formularios del panel: HMAC(SESSION_SECRET, id de sesión). No hace falta guardarlo.
 */

export function origenPermitido(origin: string | null, sitio: string, host?: string | null): boolean {
  if (!origin) return false;
  try {
    const o = new URL(origin);
    if (o.origin === new URL(sitio).origin) return true;
    // En desarrollo el sitio puede abrirse por 127.0.0.1 o por localhost.
    return Boolean(host) && o.host === host;
  } catch {
    return false;
  }
}

export function tokenCsrf(sesionId: string, secretoHex: string): string {
  return createHmac("sha256", Buffer.from(secretoHex, "hex")).update(`csrf:${sesionId}`).digest("base64url");
}

export function tokenCsrfValido(recibido: unknown, sesionId: string, secretoHex: string): boolean {
  return typeof recibido === "string" && igualesSeguro(recibido, tokenCsrf(sesionId, secretoHex));
}
