"use server";

import { revalidatePath } from "next/cache";
import { invalidarPortal } from "@/server/portal/cache";
import { z } from "zod";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { auditar } from "@/server/auditoria";
import { exigir } from "@/server/permisos";
import { SLUGS_RESERVADOS, slugSimple } from "@/lib/slug";
import { soloTexto } from "@/server/seguridad/limpiar";

export interface EstadoSecciones {
  tipo?: "ok" | "error";
  mensaje?: string;
}

const esquema = z.object({
  nombre: z.string().trim().min(2).max(60).transform(soloTexto),
  orden: z.coerce.number().int().min(0).max(999).default(0),
});

export async function crearSeccion(_p: EstadoSecciones, formData: FormData): Promise<EstadoSecciones> {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "secciones.administrar");
  const d = esquema.safeParse(Object.fromEntries(formData));
  if (!d.success) return { tipo: "error", mensaje: "Escribe un nombre de 2 a 60 caracteres." };
  const slug = slugSimple(d.data.nombre);
  // Las rutas fijas del portal no pueden ser sección (DECISIONES D5).
  if (!slug || SLUGS_RESERVADOS.has(slug)) {
    return { tipo: "error", mensaje: `"${d.data.nombre}" choca con una dirección fija del portal. Usa otro nombre.` };
  }
  if (await prisma.section.findUnique({ where: { slug } })) return { tipo: "error", mensaje: "Ya existe esa sección." };
  const sec = await prisma.section.create({ data: { nombre: d.data.nombre, slug, orden: d.data.orden } });
  await auditar({ accion: "seccion.cambiada", userId: s.usuario.id, entidad: "Section", entidadId: sec.id, detalles: { creada: slug } });
  revalidatePath("/admin/secciones");
  invalidarPortal();
  return { tipo: "ok", mensaje: `Sección "${d.data.nombre}" creada en /${slug}.` };
}

const esquemaCambio = z.object({
  id: z.uuid(),
  nombre: z.string().trim().min(2).max(60).transform(soloTexto),
  orden: z.coerce.number().int().min(0).max(999),
  activa: z.enum(["true", "false"]).optional(),
});

/** Cambia nombre, orden o si está activa. El slug no cambia (cambiaría las direcciones de las notas). */
export async function editarSeccion(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "secciones.administrar");
  const d = esquemaCambio.parse(Object.fromEntries(formData));
  await prisma.section.update({
    where: { id: d.id },
    data: { nombre: d.nombre, orden: d.orden, activa: d.activa === "true" },
  });
  await auditar({ accion: "seccion.cambiada", userId: s.usuario.id, entidad: "Section", entidadId: d.id });
  revalidatePath("/admin/secciones");
  invalidarPortal();
}
