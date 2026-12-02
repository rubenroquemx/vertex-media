import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { imagenPublica } from "@/lib/imagenes";
import { quitarAcentos } from "@/lib/slug";
import { vocabularioDe } from "@/lib/sugerencias";
import { prisma } from "@/server/db";
import { enCache } from "./cache";
import { aTarjeta, PUBLICADAS, SELECT_TARJETA, type Tarjeta } from "./tarjetas";

/** Listados del portal (SPEC 10): coberturas, municipios, secciones, temas, autores, equipo y búsqueda. */

export const POR_PAGINA = 20;

export interface Filtro {
  cobertura?: "NACIONAL" | "TABASCO";
  seccion?: string;
  municipio?: string;
  tema?: string;
  autor?: string;
}

export interface Pagina {
  total: number;
  pagina: number;
  paginas: number;
  notas: Tarjeta[];
}

function donde(f: Filtro): Prisma.ArticleWhereInput {
  return {
    ...PUBLICADAS,
    ...(f.cobertura ? { cobertura: f.cobertura } : {}),
    ...(f.seccion ? { seccion: { slug: f.seccion } } : {}),
    ...(f.municipio ? { municipio: { slug: f.municipio } } : {}),
    ...(f.tema ? { tags: { some: { slug: f.tema, deletedAt: null } } } : {}),
    ...(f.autor ? { autor: { slug: f.autor } } : {}),
  };
}

export { paginaValida } from "@/lib/paginas";

export async function cargarNotas(filtro: Filtro, pagina: number, db: PrismaClient = prisma): Promise<Pagina> {
  const where = donde(filtro);
  const [total, filas] = await Promise.all([
    db.article.count({ where }),
    db.article.findMany({
      where,
      orderBy: { publicadaEn: "desc" },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: SELECT_TARJETA,
    }),
  ]);
  return { total, pagina, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)), notas: filas.map(aTarjeta) };
}

export const notasDe = enCache(cargarNotas, "listado");

export const seccionPorSlug = enCache(async (slug: string) => {
  return prisma.section.findFirst({ where: { slug, activa: true, deletedAt: null }, select: { nombre: true, slug: true } });
}, "seccion");

export const municipioPorSlug = enCache(async (slug: string) => {
  return prisma.tag.findFirst({ where: { slug, tipo: "MUNICIPIO", deletedAt: null }, select: { nombre: true, slug: true } });
}, "municipio");

export const temaPorSlug = enCache(async (slug: string) => {
  const t = await prisma.tag.findFirst({
    where: { slug, deletedAt: null, NOT: { tipo: "MUNICIPIO" } },
    select: { nombre: true, slug: true, tipo: true, descripcion: true, cargo: true, foto: true },
  });
  return t ? { ...t, foto: imagenPublica(t.foto, 400) } : null;
}, "tema");

const SELECT_AUTOR = {
  nombre: true,
  slug: true,
  cargo: true,
  bio: true,
  redes: true,
  rol: true,
  foto: true,
} satisfies Prisma.UserSelect;

function aAutor(u: Prisma.UserGetPayload<{ select: typeof SELECT_AUTOR }>) {
  const redes = (u.redes && typeof u.redes === "object" ? (u.redes as Record<string, unknown>) : {}) as Record<string, unknown>;
  return {
    nombre: u.nombre,
    slug: u.slug,
    cargo: u.cargo,
    bio: u.bio,
    rol: u.rol,
    foto: imagenPublica(u.foto, 400),
    redes: Object.entries(redes).flatMap(([red, url]) =>
      typeof url === "string" && /^https:\/\//.test(url) ? [{ red, url }] : [],
    ),
  };
}

export type Autor = ReturnType<typeof aAutor>;

export const autorPorSlug = enCache(async (slug: string) => {
  const u = await prisma.user.findFirst({ where: { slug, activo: true, deletedAt: null }, select: SELECT_AUTOR });
  return u ? aAutor(u) : null;
}, "autor");

/** Equipo (14.1): quien firma o edita notas. Primero quien ha publicado más. */
export const equipo = enCache(async () => {
  const usuarios = await prisma.user.findMany({
    where: { activo: true, deletedAt: null },
    select: { ...SELECT_AUTOR, _count: { select: { notasAutor: { where: PUBLICADAS } } } },
    orderBy: { nombre: "asc" },
  });
  return usuarios
    .filter((u) => u._count.notasAutor > 0 || u.rol !== "REDACTOR")
    .sort((a, b) => b._count.notasAutor - a._count.notasAutor)
    .map((u) => ({ ...aAutor(u), notas: u._count.notasAutor }));
}, "equipo");

/** Fichas de personas e instituciones (directorio "Quién es quién"). */
export const directorio = enCache(async () => {
  const t = await prisma.tag.findMany({
    where: { deletedAt: null, tipo: { in: ["PERSONA", "INSTITUCION"] } },
    orderBy: { nombre: "asc" },
    select: { nombre: true, slug: true, tipo: true, cargo: true, foto: true, _count: { select: { notas: { where: PUBLICADAS } } } },
  });
  return t.map((x) => ({ nombre: x.nombre, slug: x.slug, tipo: x.tipo, cargo: x.cargo, foto: imagenPublica(x.foto, 200), notas: x._count.notas }));
}, "directorio");

// ───── Búsqueda ─────

export const BUSQUEDA_MAX = 120;

/** Búsqueda de texto completo en español sin acentos (D22), solo notas publicadas. */
export async function cargarBusqueda(consulta: string, pagina: number, db: PrismaClient = prisma): Promise<Pagina> {
  const q = quitarAcentos(consulta.trim()).slice(0, BUSQUEDA_MAX);
  if (!q) return { total: 0, pagina: 1, paginas: 1, notas: [] };
  const filas = await db.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Article"
    WHERE estado = 'PUBLICADA' AND "deletedAt" IS NULL
      AND busqueda @@ websearch_to_tsquery('public.es_sin_acentos', ${q})
    ORDER BY ts_rank_cd(busqueda, websearch_to_tsquery('public.es_sin_acentos', ${q})) DESC, "publicadaEn" DESC
    LIMIT 500`;
  const ids = filas.map((f) => f.id);
  const deEstaPagina = ids.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const notas = await db.article.findMany({ where: { id: { in: deEstaPagina } }, select: SELECT_TARJETA });
  const porId = new Map(notas.map((n) => [n.id, aTarjeta(n)]));
  return {
    total: ids.length,
    pagina,
    paginas: Math.max(1, Math.ceil(ids.length / POR_PAGINA)),
    notas: deEstaPagina.flatMap((id) => (porId.has(id) ? [porId.get(id)!] : [])),
  };
}

export const buscarNotas = enCache(cargarBusqueda, "buscar", 120);

/** Vocabulario del portal para "¿Quisiste decir…?": titulares publicados y etiquetas. */
export const vocabulario = enCache(async () => {
  const [notas, tags] = await Promise.all([
    prisma.article.findMany({ where: PUBLICADAS, select: { titular: true }, orderBy: { publicadaEn: "desc" }, take: 3000 }),
    prisma.tag.findMany({ where: { deletedAt: null }, select: { nombre: true } }),
  ]);
  return vocabularioDe([...notas.map((n) => n.titular), ...tags.map((t) => t.nombre)]);
}, "vocabulario", 900);

/** Autocompletado (SPEC 10): etiquetas y titulares que contienen lo escrito. */
export async function cargarSugerencias(consulta: string, db: PrismaClient = prisma) {
  const q = consulta.trim().slice(0, 60);
  if (q.length < 2) return [];
  const [tags, notas] = await Promise.all([
    db.tag.findMany({
      where: { deletedAt: null, nombre: { contains: q, mode: "insensitive" } },
      select: { nombre: true, slug: true, tipo: true },
      take: 5,
    }),
    db.article.findMany({
      where: { ...PUBLICADAS, titular: { contains: q, mode: "insensitive" } },
      select: { titular: true, slug: true, seccion: { select: { slug: true } } },
      orderBy: { publicadaEn: "desc" },
      take: 5,
    }),
  ]);
  return [
    ...tags.map((t) => ({
      texto: t.nombre,
      ruta: t.tipo === "MUNICIPIO" ? `/tabasco/${t.slug}` : `/tema/${t.slug}`,
      tipo: t.tipo === "MUNICIPIO" ? "Municipio" : t.tipo === "PERSONA" ? "Persona" : "Tema",
    })),
    ...notas.flatMap((n) => (n.seccion ? [{ texto: n.titular, ruta: `/${n.seccion.slug}/${n.slug}`, tipo: "Nota" }] : [])),
  ];
}

export const sugerencias = enCache(cargarSugerencias, "sugerencias", 120);
