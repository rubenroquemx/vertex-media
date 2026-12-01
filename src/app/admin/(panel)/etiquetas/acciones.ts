"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { TipoTag } from "@/generated/prisma/enums";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigir } from "@/server/permisos";
import { slugDisponible, slugSimple } from "@/lib/slug";
import { soloTexto } from "@/server/seguridad/limpiar";

export interface EstadoEtiquetas {
  tipo?: "ok" | "error";
  mensaje?: string;
}

const esquema = z.object({
  nombre: z.string().trim().min(2).max(120).transform(soloTexto),
  tipo: z.enum(TipoTag).refine((t) => t !== "MUNICIPIO", "Los municipios ya vienen cargados."),
  descripcion: z.string().trim().max(500).transform(soloTexto).optional(),
});

export async function crearEtiqueta(_p: EstadoEtiquetas, formData: FormData): Promise<EstadoEtiquetas> {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "etiquetas.administrar");
  const d = esquema.safeParse(Object.fromEntries(formData));
  if (!d.success) return { tipo: "error", mensaje: d.error.issues[0]?.message ?? "Revisa los datos." };
  const repetida = await prisma.tag.findFirst({
    where: { nombre: { equals: d.data.nombre, mode: "insensitive" }, deletedAt: null },
  });
  if (repetida) return { tipo: "error", mensaje: "Ya existe una etiqueta con ese nombre: reutilízala." };
  const slug = await slugDisponible(slugSimple(d.data.nombre), async (x) => Boolean(await prisma.tag.findUnique({ where: { slug: x } })));
  await prisma.tag.create({ data: { nombre: d.data.nombre, slug, tipo: d.data.tipo, descripcion: d.data.descripcion || null } });
  revalidatePath("/admin/etiquetas");
  return { tipo: "ok", mensaje: `Etiqueta "${d.data.nombre}" creada.` };
}

export async function borrarEtiqueta(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "etiquetas.administrar");
  const id = z.uuid().parse(formData.get("id"));
  const t = await prisma.tag.findUniqueOrThrow({ where: { id } });
  if (t.tipo === "MUNICIPIO") throw new Error("Los municipios no se borran.");
  // Borrado lógico; las notas que la usaban la pierden.
  await prisma.tag.update({ where: { id }, data: { deletedAt: new Date(), notas: { set: [] } } });
  revalidatePath("/admin/etiquetas");
}
