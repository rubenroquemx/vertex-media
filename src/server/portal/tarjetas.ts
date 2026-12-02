import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { imagenPublica, type ImagenPublica } from "@/lib/imagenes";

/** Datos mínimos de una nota para listas y tarjetas del portal (fechas como texto ISO: van al caché). */

export const SELECT_TARJETA = {
  id: true,
  slug: true,
  titular: true,
  bajada: true,
  cobertura: true,
  tipo: true,
  esBreve: true,
  impactoTabasco: true,
  publicadaEn: true,
  actualizadaEn: true,
  tiempoLectura: true,
  seccion: { select: { slug: true, nombre: true } },
  municipio: { select: { nombre: true, slug: true } },
  autor: { select: { nombre: true, slug: true } },
  imagen: { select: { variantes: true, recortes: true, ancho: true, alto: true, alt: true, credito: true, pieDeFoto: true } },
} satisfies Prisma.ArticleSelect;

export type FilaTarjeta = Prisma.ArticleGetPayload<{ select: typeof SELECT_TARJETA }>;

export interface Tarjeta {
  id: string;
  ruta: string;
  titular: string;
  bajada: string | null;
  cobertura: "NACIONAL" | "TABASCO" | null;
  tipo: "INFORMACION" | "ANALISIS" | "OPINION" | "VERIFICACION" | null;
  esBreve: boolean;
  impactoTabasco: number | null;
  seccion: string | null;
  municipio: { nombre: string; slug: string } | null;
  autor: { nombre: string; slug: string };
  publicadaEn: string | null;
  actualizadaEn: string | null;
  tiempoLectura: number;
  imagen: ImagenPublica | null;
}

export function aTarjeta(n: FilaTarjeta): Tarjeta {
  return {
    id: n.id,
    ruta: n.seccion ? `/${n.seccion.slug}/${n.slug}` : "/",
    titular: n.titular,
    bajada: n.bajada,
    cobertura: n.cobertura,
    tipo: n.tipo,
    esBreve: n.esBreve,
    impactoTabasco: n.impactoTabasco,
    seccion: n.seccion?.nombre ?? null,
    municipio: n.municipio,
    autor: n.autor,
    publicadaEn: n.publicadaEn?.toISOString() ?? null,
    actualizadaEn: n.actualizadaEn?.toISOString() ?? null,
    tiempoLectura: n.tiempoLectura,
    imagen: imagenPublica(n.imagen, 800, "16x9"),
  };
}

/** Solo notas publicadas y visibles. */
export const PUBLICADAS = { estado: "PUBLICADA", deletedAt: null } satisfies Prisma.ArticleWhereInput;
