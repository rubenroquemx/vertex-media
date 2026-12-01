import type { Rol } from "@/generated/prisma/enums";

/** Reglas de sesión y acceso (13.1), en un solo lugar y sin dependencias para probarlas. */

export const SESION = {
  inactividadMs: 8 * 60 * 60 * 1000,
  duracionMaximaMs: 7 * 24 * 60 * 60 * 1000,
  // No se escribe en la base de datos en cada clic: solo si pasaron 5 minutos.
  refrescoMs: 5 * 60 * 1000,
} as const;

export const BLOQUEO = {
  intentos: 5,
  duracionSeg: 15 * 60,
} as const;

export const SEGUNDO_FACTOR_PENDIENTE_SEG = 5 * 60;
export const RECUPERACION_MINUTOS = 30;
export const INVITACION_HORAS = 72;

export const COOKIES = {
  sesion: "__Host-vx_sesion",
  segundoFactor: "__Host-vx_2fa",
  dispositivo: "__Host-vx_disp",
} as const;

export function requiereSegundoFactor(rol: Rol): boolean {
  return rol === "ADMIN" || rol === "EDITOR";
}

export type EstadoSesion = "valida" | "inactiva" | "caducada" | "revocada";

export function estadoSesion(
  s: { createdAt: Date; ultimaVez: Date; expiraEn: Date; revocadaEn: Date | null },
  ahora = new Date(),
): EstadoSesion {
  if (s.revocadaEn) return "revocada";
  if (ahora >= s.expiraEn) return "caducada";
  if (ahora.getTime() - s.ultimaVez.getTime() >= SESION.inactividadMs) return "inactiva";
  return "valida";
}

export function debeRefrescar(ultimaVez: Date, ahora = new Date()): boolean {
  return ahora.getTime() - ultimaVez.getTime() >= SESION.refrescoMs;
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}
