"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/server/auth";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { soloTexto } from "@/server/seguridad/limpiar";

export interface EstadoCuenta {
  tipo?: "ok" | "error";
  mensaje?: string;
}

const esquemaPerfil = z.object({
  nombre: z.string().trim().min(2).max(120).transform(soloTexto),
  bio: z.string().trim().max(300).transform(soloTexto),
});

export async function guardarPerfil(_p: EstadoCuenta, formData: FormData): Promise<EstadoCuenta> {
  const s = await verificarCsrf(formData);
  const d = esquemaPerfil.safeParse(Object.fromEntries(formData));
  if (!d.success) return { tipo: "error", mensaje: "Revisa tu nombre (mínimo 2 caracteres) y tu bio (máximo 300)." };
  await prisma.user.update({ where: { id: s.usuario.id }, data: { nombre: d.data.nombre, bio: d.data.bio || null } });
  revalidatePath("/admin", "layout");
  return { tipo: "ok", mensaje: "Perfil guardado." };
}

const esquemaPassword = z
  .object({ actual: z.string().max(256), password: z.string().max(256), confirmar: z.string().max(256) })
  .refine((d) => d.password === d.confirmar, { message: "Las contraseñas nuevas no coinciden." });

export async function cambiarPassword(_p: EstadoCuenta, formData: FormData): Promise<EstadoCuenta> {
  const s = await verificarCsrf(formData);
  const d = esquemaPassword.safeParse(Object.fromEntries(formData));
  if (!d.success) return { tipo: "error", mensaje: d.error.issues[0]?.message ?? "Revisa los datos." };
  const r = await auth.cambiarContrasena(s.usuario.id, d.data.actual, d.data.password, s.sesionId);
  return r.ok ? { tipo: "ok", mensaje: "Contraseña cambiada. Se cerraron tus otras sesiones." } : { tipo: "error", mensaje: r.mensaje };
}

export async function cerrarOtrasSesiones(formData: FormData) {
  const s = await verificarCsrf(formData);
  await auth.cerrarTodas(s.usuario.id);
  // La actual también se cerró: "Cerrar todas mis sesiones" (13.1).
  revalidatePath("/admin", "layout");
}
