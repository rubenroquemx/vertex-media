"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Rol } from "@/generated/prisma/enums";
import { auth } from "@/server/auth";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { requiereSegundoFactor } from "@/server/auth/politica";
import { prisma } from "@/server/db";
import { auditar } from "@/server/auditoria";
import { avisarSeguridad } from "@/server/alertas-app";
import { exigir } from "@/server/permisos";
import { soloTexto } from "@/server/seguridad/limpiar";

export interface EstadoUsuarios {
  tipo?: "ok" | "error";
  mensaje?: string;
  enlace?: string;
}

const NOMBRES_ROL = { ADMIN: "Administrador", EDITOR: "Editor", REDACTOR: "Redactor" } as const;

const esquemaInvitar = z.object({
  nombre: z.string().trim().min(2).max(120).transform(soloTexto),
  email: z.email().max(254),
  rol: z.enum(Rol),
});

export async function invitarUsuario(_prev: EstadoUsuarios, formData: FormData): Promise<EstadoUsuarios> {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "usuarios.administrar");
  const datos = esquemaInvitar.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { tipo: "error", mensaje: "Revisa el nombre, el correo y el rol." };
  const r = await auth.invitar(s.usuario.id, datos.data);
  if (!r.ok) return { tipo: "error", mensaje: r.mensaje };
  if (datos.data.rol === "ADMIN") {
    await avisarSeguridad("Nuevo ADMIN invitado", `${s.usuario.nombre} invitó a ${datos.data.email} como ADMIN.`);
  }
  revalidatePath("/admin/usuarios");
  return {
    tipo: "ok",
    mensaje: `Invitación enviada a ${datos.data.email}. También puedes compartir este enlace (vale 72 h):`,
    enlace: r.enlace,
  };
}

const esquemaRol = z.object({ userId: z.uuid(), rol: z.enum(Rol) });

export async function cambiarRol(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "usuarios.administrar");
  const { userId, rol } = esquemaRol.parse(Object.fromEntries(formData));
  if (userId === s.usuario.id) throw new Error("No puedes cambiar tu propio rol.");
  const antes = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (antes.rol === rol) return;
  if (antes.rol === "ADMIN" && (await prisma.user.count({ where: { rol: "ADMIN", activo: true, deletedAt: null } })) <= 1) {
    throw new Error("Debe quedar al menos un ADMIN activo.");
  }
  await prisma.user.update({ where: { id: userId }, data: { rol } });
  // Si el rol nuevo exige doble factor y no lo tiene, sus sesiones se cierran: al entrar, lo configura.
  if (requiereSegundoFactor(rol) && !antes.totpSecret) await auth.cerrarTodas(userId, "admin");
  await auditar({
    accion: "usuario.rol_cambiado",
    userId: s.usuario.id,
    entidad: "User",
    entidadId: userId,
    detalles: { antes: antes.rol, despues: rol },
  });
  await avisarSeguridad(
    rol === "ADMIN" ? "Nuevo ADMIN" : "Cambio de rol",
    `${s.usuario.nombre} cambió el rol de ${antes.nombre} (${antes.email}) de ${NOMBRES_ROL[antes.rol]} a ${NOMBRES_ROL[rol]}.`,
  );
  revalidatePath("/admin/usuarios");
}

const esquemaActivo = z.object({ userId: z.uuid(), activo: z.enum(["true", "false"]) });

export async function cambiarActivo(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "usuarios.administrar");
  const { userId, activo } = esquemaActivo.parse(Object.fromEntries(formData));
  if (userId === s.usuario.id) throw new Error("No puedes desactivar tu propia cuenta.");
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (activo === "false" && u.rol === "ADMIN" && (await prisma.user.count({ where: { rol: "ADMIN", activo: true, deletedAt: null } })) <= 1) {
    throw new Error("Debe quedar al menos un ADMIN activo.");
  }
  await prisma.user.update({ where: { id: userId }, data: { activo: activo === "true" } });
  if (activo === "false") await auth.cerrarTodas(userId, "admin");
  await auditar({
    accion: activo === "true" ? "usuario.reactivado" : "usuario.desactivado",
    userId: s.usuario.id,
    entidad: "User",
    entidadId: userId,
  });
  revalidatePath("/admin/usuarios");
}
