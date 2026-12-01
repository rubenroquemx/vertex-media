import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";
import { randomBytes } from "node:crypto";
import { sha256 } from "@/server/crypto/tokens";

/**
 * Doble factor TOTP (13.1): 6 dígitos cada 30 s, se acepta un periodo antes o después.
 * Un mismo código no se puede usar dos veces (lo controla quien llama con `pasoUsado`).
 */

const EMISOR = "Vertex Noticias";

function totp(secretoBase32: string, etiqueta = "panel") {
  return new TOTP({
    issuer: EMISOR,
    label: etiqueta,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretoBase32),
  });
}

export function generarSecretoTotp(): string {
  return new Secret({ size: 20 }).base32;
}

export function uriTotp(secretoBase32: string, email: string): string {
  return totp(secretoBase32, email).toString();
}

export function qrTotp(secretoBase32: string, email: string): Promise<string> {
  return QRCode.toDataURL(uriTotp(secretoBase32, email), { margin: 1, width: 220 });
}

/**
 * Verifica el código. Regresa el número de periodo aceptado (para impedir reutilizarlo) o null.
 */
export function verificarTotp(secretoBase32: string, codigo: string, ahora = Date.now()): number | null {
  const limpio = codigo.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(limpio)) return null;
  const delta = totp(secretoBase32).validate({ token: limpio, timestamp: ahora, window: 1 });
  if (delta === null) return null;
  return Math.floor(ahora / 30_000) + delta;
}

export function codigoTotpActual(secretoBase32: string, ahora = Date.now()): string {
  return totp(secretoBase32).generate({ timestamp: ahora });
}

// ─────────── Códigos de recuperación: 10 de un solo uso (13.1) ───────────

const ALFABETO = "abcdefghjkmnpqrstuvwxyz23456789"; // sin caracteres que se confunden (0/o, 1/l/i)

export function generarCodigosRecuperacion(cantidad = 10): string[] {
  return Array.from({ length: cantidad }, () => {
    const bytes = randomBytes(10);
    const letras = Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("");
    return `${letras.slice(0, 5)}-${letras.slice(5)}`;
  });
}

export function normalizarCodigoRecuperacion(codigo: string): string {
  return codigo.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function hashCodigoRecuperacion(codigo: string): string {
  return sha256(`recuperacion:${normalizarCodigoRecuperacion(codigo)}`);
}
