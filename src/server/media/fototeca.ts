import "server-only";
import type { Media, Prisma, PrismaClient, Tag } from "@/generated/prisma/client";
import { inicioDelDia } from "@/lib/fechas";
import { prisma } from "@/server/db";
import { urlVariante } from "./servicio";

/**
 * Fototeca (SPEC 12.6): búsqueda por texto, etiqueta y fecha; marca de "ya usada" con sus notas; y las 6 fotos
 * más relevantes y recientes para una nota según sus etiquetas.
 */

export const MAX_USOS_MES = 3;

export interface FotoFototeca {
  id: string;
  alt: string;
  credito: string;
  origen: string;
  ancho: number;
  alto: number;
  url: string | null;
  pieDeFoto: string | null;
  autor: string | null;
  fechaCaptura: string | null;
  creada: string;
  etiquetas: Array<{ id: string; nombre: string }>;
  usos: number;
  /** Notas publicadas este mes con esta foto como principal (aviso a partir de 3, 12.6). */
  usosMes: number;
}

type FilaFoto = Media & { etiquetasFoto: Pick<Tag, "id" | "nombre">[]; notas: Array<{ publicadaEn: Date | null; estado: string }> };

const INCLUIR = {
  etiquetasFoto: { where: { deletedAt: null }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } },
  notas: { where: { deletedAt: null }, select: { publicadaEn: true, estado: true } },
} satisfies Prisma.MediaInclude;

function inicioDelMes(ahora = new Date()): Date {
  const hoy = inicioDelDia(ahora);
  const dia = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Mexico_City", day: "numeric" }).format(ahora));
  return new Date(hoy.getTime() - (dia - 1) * 86_400_000);
}

export function aFoto(m: FilaFoto, ahora = new Date()): FotoFototeca {
  const mes = inicioDelMes(ahora);
  return {
    id: m.id,
    alt: m.alt,
    credito: m.credito,
    origen: m.origen,
    ancho: m.ancho,
    alto: m.alto,
    url: urlVariante(m.variantes, 800),
    pieDeFoto: m.pieDeFoto,
    autor: m.autor,
    fechaCaptura: m.fechaCaptura?.toISOString() ?? null,
    creada: m.createdAt.toISOString(),
    etiquetas: m.etiquetasFoto,
    usos: m.notas.length,
    usosMes: m.notas.filter((n) => n.estado === "PUBLICADA" && n.publicadaEn && n.publicadaEn >= mes).length,
  };
}

export interface FiltroFototeca {
  q?: string;
  etiqueta?: string;
  /** "2026-12" */
  mes?: string;
  pagina?: number;
}

export const FOTOS_POR_PAGINA = 36;

export async function buscarFototeca(f: FiltroFototeca, db: PrismaClient = prisma) {
  const q = f.q?.trim().slice(0, 100);
  const where: Prisma.MediaWhereInput = {
    deletedAt: null,
    ...(q
      ? {
          OR: [
            { alt: { contains: q, mode: "insensitive" } },
            { credito: { contains: q, mode: "insensitive" } },
            { pieDeFoto: { contains: q, mode: "insensitive" } },
            { autor: { contains: q, mode: "insensitive" } },
            { descripcionIptc: { contains: q, mode: "insensitive" } },
            { etiquetasFoto: { some: { nombre: { contains: q, mode: "insensitive" }, deletedAt: null } } },
          ],
        }
      : {}),
    ...(f.etiqueta ? { etiquetasFoto: { some: { slug: f.etiqueta, deletedAt: null } } } : {}),
  };
  if (f.mes && /^\d{4}-\d{2}$/.test(f.mes)) {
    const [a, m] = f.mes.split("-").map(Number) as [number, number];
    const desde = new Date(`${f.mes}-01T00:00:00-06:00`);
    const hasta = new Date(`${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01T00:00:00-06:00`);
    // Por la fecha de la cámara si la hay; si no, por la de subida.
    where.AND = [{ OR: [{ fechaCaptura: { gte: desde, lt: hasta } }, { fechaCaptura: null, createdAt: { gte: desde, lt: hasta } }] }];
  }
  const pagina = Math.max(1, f.pagina ?? 1);
  const [total, filas] = await Promise.all([
    db.media.count({ where }),
    db.media.findMany({ where, include: INCLUIR, orderBy: { createdAt: "desc" }, skip: (pagina - 1) * FOTOS_POR_PAGINA, take: FOTOS_POR_PAGINA }),
  ]);
  return { total, pagina, fotos: filas.map((m) => aFoto(m)) };
}

/** Las 6 fotos más relevantes para una nota: más etiquetas en común primero; luego, las más recientes. */
export async function sugerenciasPorEtiquetas(tagIds: string[], limite = 6, db: PrismaClient = prisma): Promise<FotoFototeca[]> {
  if (!tagIds.length) return [];
  const filas = await db.media.findMany({
    where: { deletedAt: null, etiquetasFoto: { some: { id: { in: tagIds } } } },
    include: { ...INCLUIR, etiquetasFoto: { where: { deletedAt: null }, select: { id: true, nombre: true } } },
    orderBy: { createdAt: "desc" },
    take: 60,
  });
  const comunes = (m: FilaFoto) => m.etiquetasFoto.filter((t) => tagIds.includes(t.id)).length;
  return filas
    .sort((a, b) => comunes(b) - comunes(a) || b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, limite)
    .map((m) => aFoto(m));
}

export async function fotoPorId(id: string, db: PrismaClient = prisma) {
  const m = await db.media.findFirst({ where: { id, deletedAt: null }, include: INCLUIR });
  return m ? aFoto(m) : null;
}

/** Etiquetas de una foto (persona, institución, municipio, tema). Solo quien la subió o un editor. */
export async function guardarEtiquetasFoto(
  actor: { id: string; esEditor: boolean },
  id: string,
  tagIds: string[],
  db: PrismaClient = prisma,
) {
  const media = await db.media.findFirst({ where: { id, deletedAt: null }, select: { subidaPorId: true } });
  if (!media) throw new Error("La imagen no existe.");
  if (!actor.esEditor && media.subidaPorId !== actor.id) throw new Error("No puedes cambiar esta imagen.");
  const validas = await db.tag.findMany({ where: { id: { in: tagIds.slice(0, 30) }, deletedAt: null }, select: { id: true } });
  await db.media.update({ where: { id }, data: { etiquetasFoto: { set: validas.map((t) => ({ id: t.id })) } } });
}
