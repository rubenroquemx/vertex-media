import "server-only";
import type { NodoTipTap } from "@/lib/notas/documento";
import type { DatosPlantilla } from "@/components/nota/PlantillaNota";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { urlVariante } from "@/server/media/servicio";
import { enCache } from "@/server/portal/cache";

const INCLUIR = {
  autor: { select: { nombre: true } },
  editor: { select: { nombre: true } },
  seccion: { select: { nombre: true, slug: true } },
  imagen: true,
  revisiones: {
    where: { esCorreccionPublica: true },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, textoCorreccion: true },
  },
} satisfies Prisma.ArticleInclude;

export function aPlantilla(n: Prisma.ArticleGetPayload<{ include: typeof INCLUIR }>): DatosPlantilla {
  return {
    titular: n.titular,
    bajada: n.bajada,
    quePaso: n.quePaso,
    porQueImporta: n.porQueImporta,
    queSigue: n.queSigue,
    cuerpo: n.cuerpo as unknown as NodoTipTap,
    cobertura: n.cobertura,
    tipo: n.tipo,
    seccion: n.seccion?.nombre ?? null,
    autor: n.autor.nombre,
    editor: n.editor?.nombre ?? null,
    publicadaEn: n.publicadaEn?.toISOString() ?? null,
    actualizadaEn: n.actualizadaEn?.toISOString() ?? null,
    tiempoLectura: n.tiempoLectura,
    iaUsada: n.iaUsada,
    imagen: n.imagen
      ? { src: urlVariante(n.imagen.variantes, 1200), alt: n.imagen.alt, credito: n.imagen.credito, pie: n.imagen.pieDeFoto }
      : null,
    correcciones: n.revisiones.map((r) => ({ fecha: r.createdAt.toISOString(), texto: r.textoCorreccion ?? "" })),
  };
}

/** Nota publicada por sección y slug (solo PUBLICADA: borradores y retiradas nunca se muestran aquí). */
export const notaPublicada = enCache(cargarNotaPublicada, "nota");

async function cargarNotaPublicada(seccion: string, slug: string) {
  const n = await prisma.article.findFirst({
    where: { slug, estado: "PUBLICADA", deletedAt: null, seccion: { slug: seccion } },
    include: INCLUIR,
  });
  return n ? aPlantilla(n) : null;
}

/** Cualquier nota por id, para la vista previa del panel. */
export async function notaParaVistaPrevia(id: string) {
  const n = await prisma.article.findFirst({ where: { id, deletedAt: null }, include: INCLUIR });
  return n ? aPlantilla(n) : null;
}

/** Registro público de correcciones (/correcciones), lo más reciente arriba. */
export const correccionesPublicas = enCache(cargarCorrecciones, "correcciones");

async function cargarCorrecciones(limite = 100) {
  const filas = await prisma.articleRevision.findMany({
    where: { esCorreccionPublica: true, article: { estado: "PUBLICADA", deletedAt: null } },
    orderBy: { createdAt: "desc" },
    take: limite,
    select: {
      createdAt: true,
      textoCorreccion: true,
      article: { select: { titular: true, slug: true, seccion: { select: { slug: true } } } },
    },
  });
  return filas.map((f) => ({ ...f, createdAt: f.createdAt.toISOString() }));
}

/** Para el proxy: redirección 301 o 410 de una dirección de nota. */
export async function resolverRutaNota(ruta: string, slug: string): Promise<{ tipo: "301"; destino: string } | { tipo: "410" } | null> {
  const r = await prisma.redirect.findFirst({ where: { origen: ruta, deletedAt: null }, select: { destino: true, codigo: true } });
  if (r) return { tipo: "301", destino: r.destino };
  const n = await prisma.article.findFirst({ where: { slug, deletedAt: null }, select: { estado: true } });
  if (n?.estado === "RETIRADA") return { tipo: "410" };
  return null;
}
