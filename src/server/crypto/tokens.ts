import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** Token aleatorio de 32 bytes en base64url (cookies, invitaciones, recuperación). */
export function generarToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** SHA-256 en hexadecimal. Los tokens se guardan solo así, nunca en claro. */
export function sha256(valor: string): string {
  return createHash("sha256").update(valor, "utf8").digest("hex");
}

export function igualesSeguro(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
