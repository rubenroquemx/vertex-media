import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM para secretos guardados en la base de datos (secretos TOTP, 13.1).
 * Formato: v1.<iv>.<tag>.<texto cifrado>, todo en base64url.
 */

const VERSION = "v1";

function clave(hex: string): Buffer {
  const k = Buffer.from(hex, "hex");
  if (k.length !== 32) throw new Error("La clave de cifrado debe tener 32 bytes");
  return k;
}

export function cifrar(texto: string, claveHex: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", clave(claveHex), iv);
  const cifrado = Buffer.concat([cipher.update(texto, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), cifrado.toString("base64url")].join(".");
}

export function descifrar(paquete: string, claveHex: string): string {
  const [version, iv, tag, datos] = paquete.split(".");
  if (version !== VERSION || !iv || !tag || datos === undefined) throw new Error("Formato de cifrado inválido");
  const decipher = createDecipheriv("aes-256-gcm", clave(claveHex), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(datos, "base64url")), decipher.final()]).toString("utf8");
}
