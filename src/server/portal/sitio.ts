import "server-only";
import { z } from "zod";
import { prisma } from "@/server/db";
import { enCache } from "./cache";

/** Datos que comparten todas las páginas del portal: nombre, menú, municipios y redes. */

export interface EnlaceMenu {
  nombre: string;
  slug: string;
}

export interface DatosSitio {
  nombre: string;
  secciones: EnlaceMenu[];
  municipios: EnlaceMenu[];
  redes: { x?: string; facebook?: string; instagram?: string; tiktok?: string; youtube?: string };
  whatsapp: string | null;
}

const url = z.url({ protocol: /^https$/ });
const esquemaRedes = z
  .object({
    x: url.optional(),
    facebook: url.optional(),
    instagram: url.optional(),
    tiktok: url.optional(),
    youtube: url.optional(),
  })
  .catch({});

export async function leerAjuste(clave: string): Promise<unknown> {
  const s = await prisma.setting.findFirst({ where: { clave, deletedAt: null }, select: { valor: true } });
  return s?.valor ?? null;
}

export async function cargarSitio(): Promise<DatosSitio> {
  const [nombre, redes, whatsapp, secciones, municipios] = await Promise.all([
    leerAjuste("nombreMedio"),
    leerAjuste("redes"),
    leerAjuste("canalWhatsapp"),
    prisma.section.findMany({
      where: { activa: true, deletedAt: null },
      orderBy: [{ orden: "asc" }, { nombre: "asc" }],
      select: { nombre: true, slug: true },
    }),
    prisma.tag.findMany({
      where: { tipo: "MUNICIPIO", deletedAt: null },
      orderBy: { nombre: "asc" },
      select: { nombre: true, slug: true },
    }),
  ]);
  return {
    nombre: typeof nombre === "string" && nombre.trim() ? nombre.trim() : "Vertex",
    secciones,
    // Orden alfabético del español (Cárdenas antes de Centla), sin depender de la intercalación de la base.
    municipios: [...municipios].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    redes: esquemaRedes.parse(redes ?? {}),
    whatsapp: url.safeParse(whatsapp).success ? (whatsapp as string) : null,
  };
}

export const datosSitio = enCache(cargarSitio, "sitio");
