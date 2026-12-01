import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "@/generated/prisma/client";
import { env } from "@/server/env";
import { tokenCsrf, tokenCsrfValido } from "@/server/seguridad/csrf";
import { sha256 } from "@/server/crypto/tokens";
import { auth } from "./index";
import { COOKIES, SESION, SEGUNDO_FACTOR_PENDIENTE_SEG, requiereSegundoFactor } from "./politica";
import type { SesionCreada } from "./servicio";

const BASE_COOKIE = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" };

export async function guardarCookiesSesion(s: SesionCreada) {
  const c = await cookies();
  c.set(COOKIES.sesion, s.token, { ...BASE_COOKIE, maxAge: SESION.duracionMaximaMs / 1000 });
  c.set(COOKIES.dispositivo, s.dispositivoToken, { ...BASE_COOKIE, maxAge: 400 * 24 * 3600 });
  c.delete(COOKIES.segundoFactor);
}

export async function guardarCookiePendiente(token: string) {
  (await cookies()).set(COOKIES.segundoFactor, token, { ...BASE_COOKIE, maxAge: SEGUNDO_FACTOR_PENDIENTE_SEG * 2 });
}

export async function leerCookie(nombre: string): Promise<string | undefined> {
  return (await cookies()).get(nombre)?.value;
}

export async function borrarCookieSesion() {
  (await cookies()).delete(COOKIES.sesion);
}

export interface SesionActual {
  sesionId: string;
  usuario: User;
  csrf: string;
}

/** Sesión de la solicitud actual (una sola consulta por solicitud). */
export const sesionActual = cache(async (): Promise<SesionActual | null> => {
  // Primero la cookie: hace la página dinámica antes de tocar la base de datos.
  const token = await leerCookie(COOKIES.sesion);
  if (!token) return null;
  const r = await auth.obtenerSesion(token);
  if (!r) return null;
  // Un EDITOR o ADMIN sin doble factor (por ejemplo, tras un cambio de rol) no tiene sesión válida:
  // al volver a entrar, el login le pide configurarlo.
  if (requiereSegundoFactor(r.usuario.rol) && !r.usuario.totpSecret) return null;
  return { sesionId: r.sesion.id, usuario: r.usuario, csrf: tokenCsrf(r.sesion.id, env().SESSION_SECRET) };
});

/** Para páginas y acciones del panel: sin sesión válida, a la pantalla de entrada. */
export async function requerirSesion(): Promise<SesionActual> {
  const s = await sesionActual();
  if (!s) redirect("/admin/entrar");
  return s;
}

/** Revisa el token CSRF de un formulario del panel (13.1). */
export async function verificarCsrf(formData: FormData): Promise<SesionActual> {
  const s = await requerirSesion();
  if (!tokenCsrfValido(formData.get("csrf"), s.sesionId, env().SESSION_SECRET)) {
    throw new Error("Solicitud no válida. Recarga la página e inténtalo de nuevo.");
  }
  return s;
}

/** IP del cliente (la pone Caddy en X-Forwarded-For). Solo se usa con hash para los límites. */
export async function claveCliente(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  return sha256(`ip:${ip}`).slice(0, 32);
}

export async function agenteUsuario(): Promise<string | null> {
  return (await headers()).get("user-agent");
}
