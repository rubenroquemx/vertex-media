"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/server/auth";
import { COOKIES } from "@/server/auth/politica";
import {
  agenteUsuario,
  borrarCookieSesion,
  claveCliente,
  guardarCookiePendiente,
  guardarCookiesSesion,
  leerCookie,
  verificarCsrf,
} from "@/server/auth/sesion-actual";
import { almacenRedis } from "@/server/redis";
import { LIMITES, revisarLimite, type ReglaLimite } from "@/server/seguridad/limites";

export interface EstadoFormulario {
  mensaje?: string;
  tipo?: "error" | "ok";
  codigos?: string[];
}

const DEMASIADOS = "Demasiados intentos. Espera unos minutos y vuelve a intentarlo.";

async function limitar(regla: ReglaLimite): Promise<boolean> {
  return (await revisarLimite(almacenRedis, regla, await claveCliente())).permitido;
}

async function contexto() {
  return { userAgent: await agenteUsuario(), dispositivoToken: (await leerCookie(COOKIES.dispositivo)) ?? null };
}

const esquemaEntrar = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(256),
});

export async function entrar(_prev: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  if (!(await limitar(LIMITES.login))) return { tipo: "error", mensaje: DEMASIADOS };
  const datos = esquemaEntrar.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!datos.success) return { tipo: "error", mensaje: "Escribe tu correo y tu contraseña." };

  const r = await auth.iniciarSesion({ ...datos.data, ...(await contexto()) });
  switch (r.tipo) {
    case "error":
      return { tipo: "error", mensaje: r.mensaje };
    case "segundo_factor":
      await guardarCookiePendiente(r.tokenPendiente);
      redirect("/admin/entrar/verificar");
    case "configurar_2fa":
      await guardarCookiePendiente(r.tokenPendiente);
      redirect("/admin/entrar/configurar");
    case "sesion":
      await guardarCookiesSesion(r.sesion);
      redirect("/admin");
  }
}

const esquemaCodigo = z.object({ codigo: z.string().trim().min(6).max(20) });

export async function verificar(_prev: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  if (!(await limitar(LIMITES.segundoFactor))) return { tipo: "error", mensaje: DEMASIADOS };
  const datos = esquemaCodigo.safeParse({ codigo: formData.get("codigo") });
  if (!datos.success) return { tipo: "error", mensaje: "Escribe el código de 6 dígitos o un código de recuperación." };
  const pendiente = await leerCookie(COOKIES.segundoFactor);
  if (!pendiente) redirect("/admin/entrar");

  const r = await auth.verificarSegundoFactor({ tokenPendiente: pendiente, codigo: datos.data.codigo, ...(await contexto()) });
  if (!r.ok) {
    if (r.caducado) redirect("/admin/entrar?caducado=1");
    return { tipo: "error", mensaje: r.mensaje };
  }
  await guardarCookiesSesion(r.sesion);
  redirect("/admin");
}

export async function activarDobleFactor(_prev: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  if (!(await limitar(LIMITES.segundoFactor))) return { tipo: "error", mensaje: DEMASIADOS };
  const datos = esquemaCodigo.safeParse({ codigo: formData.get("codigo") });
  if (!datos.success) return { tipo: "error", mensaje: "Escribe el código de 6 dígitos que muestra tu aplicación." };
  const pendiente = await leerCookie(COOKIES.segundoFactor);
  if (!pendiente) redirect("/admin/entrar");

  const r = await auth.activarSegundoFactor({ tokenPendiente: pendiente, codigo: datos.data.codigo, ...(await contexto()) });
  if (!r.ok) {
    if (r.caducado) redirect("/admin/entrar?caducado=1");
    return { tipo: "error", mensaje: r.mensaje };
  }
  await guardarCookiesSesion(r.sesion);
  // Los códigos se muestran una sola vez; después se continúa al panel.
  return { tipo: "ok", codigos: r.codigos };
}

const esquemaEmail = z.object({ email: z.email().max(254) });

export async function solicitarRecuperacion(_prev: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const respuesta: EstadoFormulario = {
    tipo: "ok",
    mensaje: "Si el correo pertenece a una cuenta activa, en unos minutos recibirás un enlace para crear una contraseña nueva.",
  };
  if (!(await limitar(LIMITES.recuperar))) return { tipo: "error", mensaje: DEMASIADOS };
  const datos = esquemaEmail.safeParse({ email: formData.get("email") });
  if (!datos.success) return { tipo: "error", mensaje: "Escribe un correo válido." };
  await auth.solicitarRecuperacion(datos.data.email);
  return respuesta;
}

const esquemaNueva = z
  .object({
    token: z.string().min(20).max(100),
    password: z.string().max(256),
    confirmar: z.string().max(256),
  })
  .refine((d) => d.password === d.confirmar, { message: "Las contraseñas no coinciden." });

export async function restablecer(_prev: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  if (!(await limitar(LIMITES.recuperar))) return { tipo: "error", mensaje: DEMASIADOS };
  const datos = esquemaNueva.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { tipo: "error", mensaje: datos.error.issues[0]?.message ?? "Revisa los datos." };
  const r = await auth.recuperarContrasena(datos.data.token, datos.data.password);
  if (!r.ok) return { tipo: "error", mensaje: r.mensaje };
  redirect("/admin/entrar?recuperada=1");
}

export async function aceptarInvitacion(_prev: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  if (!(await limitar(LIMITES.invitacion))) return { tipo: "error", mensaje: DEMASIADOS };
  const datos = esquemaNueva.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { tipo: "error", mensaje: datos.error.issues[0]?.message ?? "Revisa los datos." };
  const r = await auth.aceptarInvitacion({ token: datos.data.token, password: datos.data.password, ...(await contexto()) });
  if (!r.ok) return { tipo: "error", mensaje: r.mensaje };
  if ("configurar2fa" in r) {
    await guardarCookiePendiente(r.configurar2fa);
    redirect("/admin/entrar/configurar");
  }
  await guardarCookiesSesion(r.sesion);
  redirect("/admin");
}

export async function salir(formData: FormData): Promise<void> {
  const s = await verificarCsrf(formData);
  await auth.cerrarSesion(s.sesionId, s.usuario.id);
  await borrarCookieSesion();
  redirect("/admin/entrar");
}
