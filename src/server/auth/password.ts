import { hash, verify } from "@node-rs/argon2";
import { dictionary } from "@zxcvbn-ts/language-common";
import { quitarAcentos } from "@/lib/slug";

/**
 * Contraseñas (13.1): Argon2id, mínimo 12 caracteres, se rechazan las comunes (lista local de
 * ~49,000 contraseñas de @zxcvbn-ts más palabras obvias del portal).
 */

// Parámetros recomendados por OWASP para Argon2id (19 MiB, 2 iteraciones).
const OPCIONES = { algorithm: 2 /* Argon2id */, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const LONGITUD_MINIMA = 12;
export const LONGITUD_MAXIMA = 128;

const COMUNES = new Set(dictionary["passwords-common"].map((p) => p.toLowerCase()));
const PALABRAS_OBVIAS = [
  "contrasena", "password", "vertex", "noticias", "tabasco", "villahermosa", "mexico", "admin",
  "qwerty", "123456", "abcdef",
];

export type MotivoRechazo = "corta" | "larga" | "comun" | "repetida" | "contiene_correo";

export const MENSAJES_RECHAZO: Record<MotivoRechazo, string> = {
  corta: `Usa al menos ${LONGITUD_MINIMA} caracteres.`,
  larga: `Usa como máximo ${LONGITUD_MAXIMA} caracteres.`,
  comun: "Esa contraseña es demasiado común. Prueba una frase de varias palabras.",
  repetida: "Evita repetir el mismo carácter o secuencias.",
  contiene_correo: "No uses tu correo dentro de la contraseña.",
};

export function revisarContrasena(password: string, email?: string): MotivoRechazo | null {
  if (password.length < LONGITUD_MINIMA) return "corta";
  if (password.length > LONGITUD_MAXIMA) return "larga";
  const normal = quitarAcentos(password).toLowerCase();
  if (/^(.)\1+$/.test(normal) || /^(.{1,3})\1{3,}$/.test(normal)) return "repetida";
  if (COMUNES.has(normal)) return "comun";
  const sinRelleno = normal.replace(/[^a-z]/g, "");
  if (COMUNES.has(sinRelleno) && sinRelleno.length >= 4 && normal.length - sinRelleno.length <= 6) return "comun";
  if (PALABRAS_OBVIAS.some((p) => sinRelleno === p || (normal.includes(p) && normal.length - p.length <= 6))) {
    return "comun";
  }
  const usuario = email?.split("@")[0]?.toLowerCase();
  if (usuario && usuario.length >= 4 && normal.includes(usuario)) return "contiene_correo";
  return null;
}

export function hashContrasena(password: string): Promise<string> {
  return hash(password, OPCIONES);
}

export async function verificarContrasena(hashGuardado: string, password: string): Promise<boolean> {
  try {
    return await verify(hashGuardado, password);
  } catch {
    return false;
  }
}

// Hash de relleno para gastar el mismo tiempo cuando el correo no existe (no revela si existe).
let hashFalso: Promise<string> | undefined;
export async function verificarContraHashFalso(password: string): Promise<false> {
  hashFalso ??= hashContrasena("contrasena-de-relleno-que-nunca-coincide");
  await verificarContrasena(await hashFalso, password);
  return false;
}
