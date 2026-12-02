import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Aviso del worker a la web para invalidar el caché del portal (D40): el worker publica las notas programadas
 * en otro proceso y no puede tocar el caché de Next.js directamente.
 * La firma es un HMAC con SESSION_SECRET sobre la hora en minutos: vale ±2 minutos y no viaja el secreto.
 */

const PROPOSITO = "vertex:revalidar-portal";

export function firmaAviso(secreto: string, minuto = Math.floor(Date.now() / 60_000)): string {
  return `${minuto}.${createHmac("sha256", secreto).update(`${PROPOSITO}:${minuto}`).digest("hex")}`;
}

export function avisoValido(firma: string | null, secreto: string, ahora = Date.now()): boolean {
  if (!firma) return false;
  const m = /^(\d{1,12})\.([0-9a-f]{64})$/.exec(firma);
  if (!m) return false;
  const minuto = Number(m[1]);
  if (Math.abs(minuto - Math.floor(ahora / 60_000)) > 2) return false;
  const esperada = Buffer.from(firmaAviso(secreto, minuto).split(".")[1]!, "hex");
  return timingSafeEqual(esperada, Buffer.from(m[2]!, "hex"));
}
