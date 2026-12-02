import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { env } from "@/server/env";
import { imagenPublica } from "@/lib/imagenes";
import { HORAS_NOTICIAS, MAX_NOTICIAS, type EntradaNoticia, type EntradaSitemap, type ItemRss } from "@/lib/seo/xml";
import { enCache } from "./cache";
import { PUBLICADAS } from "./tarjetas";

/**
 * Datos de los sitemaps y del RSS (12.3, 14.4). Todo sale de notas publicadas; se cachea con la etiqueta del
 * portal y se renueva al publicar, corregir o retirar (D40). Las notas automáticas de la Fase 5 quedarán fuera.
 */

export const abs = (ruta: string) => new URL(ruta, `${env().SITE_URL.replace(/\/$/, "")}/`).toString();

const rutaDe = (n: { slug: string; seccion: { slug: string } | null }) => (n.seccion ? `/${n.seccion.slug}/${n.slug}` : null);

const CON_SECCION = { ...PUBLICADAS, seccionId: { not: null } } satisfies Prisma.ArticleWhereInput;

/** Meses (AAAA-MM, en hora de CDMX) que tienen notas publicadas, del más reciente al más viejo, con su última fecha. */
export const mesesConNotas = enCache(async () => {
  const filas = await prisma.$queryRaw<Array<{ mes: string; ultima: Date }>>`
    SELECT to_char("publicadaEn" AT TIME ZONE 'America/Mexico_City', 'YYYY-MM') AS mes,
           max(COALESCE("actualizadaEn", "publicadaEn")) AS ultima
    FROM "Article"
    WHERE estado = 'PUBLICADA' AND "deletedAt" IS NULL AND "seccionId" IS NOT NULL AND "publicadaEn" IS NOT NULL
    GROUP BY 1 ORDER BY 1 DESC`;
  return filas.map((f) => ({ mes: f.mes, ultima: f.ultima.toISOString() }));
}, "sitemap-meses");

/** Rango UTC de un mes de CDMX (sin horario de verano desde 2022: siempre UTC-6). */
function rangoMes(mes: string): { desde: Date; hasta: Date } {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return { desde: new Date(Date.UTC(a, m - 1, 1, 6)), hasta: new Date(Date.UTC(a, m, 1, 6)) };
}

export const notasDelMes = enCache(async (mes: string): Promise<EntradaSitemap[]> => {
  const { desde, hasta } = rangoMes(mes);
  const notas = await prisma.article.findMany({
    where: { ...CON_SECCION, publicadaEn: { gte: desde, lt: hasta } },
    orderBy: { publicadaEn: "desc" },
    select: { slug: true, publicadaEn: true, actualizadaEn: true, seccion: { select: { slug: true } } },
    take: 50_000,
  });
  return notas.flatMap((n) => {
    const r = rutaDe(n);
    return r ? [{ url: abs(r), lastmod: (n.actualizadaEn ?? n.publicadaEn)?.toISOString() ?? null }] : [];
  });
}, "sitemap-mes");

/** Sitemap de noticias: últimas 48 h, sin Breves (10.5), máximo 1,000. */
export const notasRecientes = enCache(async (): Promise<EntradaNoticia[]> => {
  const notas = await prisma.article.findMany({
    where: { ...CON_SECCION, esBreve: false, publicadaEn: { gte: new Date(Date.now() - HORAS_NOTICIAS * 3600_000) } },
    orderBy: { publicadaEn: "desc" },
    select: { slug: true, titular: true, publicadaEn: true, seccion: { select: { slug: true } } },
    take: MAX_NOTICIAS,
  });
  return notas.flatMap((n) => {
    const r = rutaDe(n);
    return r && n.publicadaEn ? [{ url: abs(r), titulo: n.titular, publicadaEn: n.publicadaEn.toISOString() }] : [];
  });
}, "sitemap-noticias");

/** Páginas que no son notas: portada, coberturas, secciones, municipios, temas, autores y páginas de 14.1. */
export const paginasDelSitio = enCache(async (): Promise<EntradaSitemap[]> => {
  const [secciones, etiquetas, autores, paginas] = await Promise.all([
    prisma.section.findMany({ where: { activa: true, deletedAt: null }, select: { slug: true } }),
    prisma.tag.findMany({ where: { deletedAt: null, notas: { some: PUBLICADAS } }, select: { slug: true, tipo: true } }),
    prisma.user.findMany({ where: { activo: true, deletedAt: null, notasAutor: { some: PUBLICADAS } }, select: { slug: true } }),
    prisma.page.findMany({ where: { publicada: true, deletedAt: null }, select: { slug: true, updatedAt: true } }),
  ]);
  const rutas: EntradaSitemap[] = [
    { url: abs("/") },
    { url: abs("/nacional") },
    { url: abs("/tabasco") },
    { url: abs("/tema") },
    { url: abs("/equipo") },
    { url: abs("/correcciones") },
    { url: abs("/boletin") },
    ...secciones.map((s) => ({ url: abs(`/${s.slug}`) })),
    ...etiquetas.map((t) => ({ url: abs(t.tipo === "MUNICIPIO" ? `/tabasco/${t.slug}` : `/tema/${t.slug}`) })),
    ...autores.map((a) => ({ url: abs(`/autor/${a.slug}`) })),
    ...paginas.map((p) => ({ url: abs(`/${p.slug}`), lastmod: p.updatedAt.toISOString() })),
  ];
  return rutas;
}, "sitemap-paginas");

/** Sitemap de imágenes: la principal de cada nota, sin imágenes de otros medios (12.6). */
export const imagenesDeNotas = enCache(async (): Promise<EntradaSitemap[]> => {
  const notas = await prisma.article.findMany({
    where: { ...CON_SECCION, imagen: { origen: { not: "TERCERO" }, deletedAt: null } },
    orderBy: { publicadaEn: "desc" },
    select: {
      slug: true,
      seccion: { select: { slug: true } },
      imagen: { select: { variantes: true, recortes: true, ancho: true, alto: true, alt: true, credito: true, pieDeFoto: true } },
    },
    take: 50_000,
  });
  return notas.flatMap((n) => {
    const r = rutaDe(n);
    const img = imagenPublica(n.imagen, 1600);
    return r && img ? [{ url: abs(r), imagenes: [{ url: abs(img.src) }] }] : [];
  });
}, "sitemap-imagenes");

export type FiltroRss = { cobertura: "NACIONAL" | "TABASCO" } | { seccion: string } | null;

/** Las 30 notas más recientes del feed (todas, o por cobertura o sección). */
export const itemsRss = enCache(async (filtro: FiltroRss): Promise<ItemRss[]> => {
  const where: Prisma.ArticleWhereInput = {
    ...CON_SECCION,
    ...(filtro && "cobertura" in filtro ? { cobertura: filtro.cobertura } : {}),
    ...(filtro && "seccion" in filtro ? { seccion: { slug: filtro.seccion } } : {}),
  };
  const notas = await prisma.article.findMany({
    where,
    orderBy: { publicadaEn: "desc" },
    take: 30,
    select: {
      slug: true,
      titular: true,
      bajada: true,
      publicadaEn: true,
      seccion: { select: { slug: true, nombre: true } },
      autor: { select: { nombre: true } },
      imagen: { select: { variantes: true, recortes: true, ancho: true, alto: true, alt: true, credito: true, pieDeFoto: true } },
    },
  });
  return notas.flatMap((n) => {
    const r = rutaDe(n);
    if (!r || !n.publicadaEn) return [];
    const img = imagenPublica(n.imagen, 1200, "16x9");
    return [
      {
        url: abs(r),
        titulo: n.titular,
        descripcion: n.bajada,
        publicadaEn: n.publicadaEn.toISOString(),
        autor: n.autor.nombre,
        categoria: n.seccion?.nombre ?? null,
        imagen: img ? { url: abs(img.src), ancho: img.ancho, alto: img.alto } : null,
      },
    ];
  });
}, "rss");
