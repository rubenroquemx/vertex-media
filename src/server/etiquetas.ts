import "server-only";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import type { TipoTag } from "@/generated/prisma/enums";
import { prisma } from "@/server/db";
import { slugDisponible, slugSimple } from "@/lib/slug";
import { soloTexto } from "@/server/seguridad/limpiar";

export const nombreEtiqueta = z
  .string()
  .trim()
  .min(2, "El nombre de la etiqueta necesita al menos 2 caracteres.")
  .max(120)
  .transform(soloTexto);

export interface EtiquetaCreada {
  id: string;
  nombre: string;
  tipo: TipoTag;
  /** false si ya existía una con el mismo nombre (sin importar mayúsculas) y se reutilizó. */
  creada: boolean;
}

/**
 * Crea una etiqueta o, si ya hay una con ese nombre, la regresa (no se duplican temas).
 * Los permisos los revisa quien la llama.
 */
export async function crearOReutilizarEtiqueta(
  nombre: string,
  tipo: TipoTag,
  descripcion?: string | null,
  db: PrismaClient = prisma,
): Promise<EtiquetaCreada> {
  if (tipo === "MUNICIPIO") throw new Error("Los municipios ya vienen cargados.");
  const existente = await db.tag.findFirst({
    where: { nombre: { equals: nombre, mode: "insensitive" }, deletedAt: null },
  });
  if (existente) return { id: existente.id, nombre: existente.nombre, tipo: existente.tipo, creada: false };
  const slug = await slugDisponible(slugSimple(nombre), async (x) => Boolean(await db.tag.findUnique({ where: { slug: x } })));
  const t = await db.tag.create({ data: { nombre, slug, tipo, descripcion: descripcion || null } });
  return { id: t.id, nombre: t.nombre, tipo: t.tipo, creada: true };
}
