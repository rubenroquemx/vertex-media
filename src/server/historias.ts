import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { imagenPublica, type ImagenPublica } from "@/lib/imagenes";
import { prisma } from "@/server/db";
import { TITULO_CORTO_MAX } from "./historias-sync";
import { enCache } from "./portal/cache";

/** Historias del día para el portal (SPEC 10.2): categorías vigentes y archivo por fecha. Las categorías salen de cada nota (D55). */

// ───── Para el portal ─────

export interface TarjetaHistoria {
  id: string;
  tipo: "NOTA" | "ESENCIAL";
  notaId: string | null;
  titular: string;
  ruta: string;
  imagen: ImagenPublica | null;
}

export interface CategoriaHistoria {
  clave: string;
  nombre: string;
  tarjetas: TarjetaHistoria[];
}

const SELECT = {
  id: true,
  tipo: true,
  orden: true,
  article: {
    select: {
      id: true,
      titular: true,
      tituloCorto: true,
      slug: true,
      estado: true,
      deletedAt: true,
      cobertura: true,
      seccion: { select: { slug: true } },
      tags: { where: { tipo: "TEMA", deletedAt: null }, select: { nombre: true, slug: true } },
      imagen: { select: { variantes: true, recortes: true, ancho: true, alto: true, alt: true, credito: true, pieDeFoto: true } },
    },
  },
} satisfies Prisma.StoryCardSelect;

type Fila = Prisma.StoryCardGetPayload<{ select: typeof SELECT }>;

export function titularCorto(n: { titular: string; tituloCorto: string | null }): string {
  const t = n.tituloCorto?.trim() || n.titular;
  return t.length <= TITULO_CORTO_MAX ? t : `${t.slice(0, TITULO_CORTO_MAX - 1).trimEnd()}…`;
}

function aTarjeta(f: Fila): TarjetaHistoria | null {
  if (f.tipo === "ESENCIAL") return { id: f.id, tipo: "ESENCIAL", notaId: null, titular: "Lo esencial hoy", ruta: "/", imagen: null };
  const a = f.article;
  if (!a || a.deletedAt || a.estado !== "PUBLICADA" || !a.seccion) return null;
  return {
    id: f.id,
    tipo: "NOTA",
    notaId: a.id,
    titular: titularCorto(a),
    ruta: `/${a.seccion.slug}/${a.slug}`,
    imagen: imagenPublica(a.imagen, 1080, "9x16"),
  };
}

/** Las historias vigentes agrupadas: Lo esencial, Hoy en Tabasco, Hoy en el país, Congreso, Rumbo a 2027 y temas activos. */
export async function cargarHistorias(db: PrismaClient = prisma, ahora = new Date()): Promise<CategoriaHistoria[]> {
  const filas = await db.storyCard.findMany({
    where: { deletedAt: null, caducaEn: { gt: ahora } },
    orderBy: [{ orden: "asc" }, { createdAt: "asc" }],
    select: SELECT,
  });
  const notas = filas.flatMap((f) => {
    const t = aTarjeta(f);
    return t ? [{ t, a: f.article }] : [];
  });
  const de = (filtro: (a: NonNullable<Fila["article"]>) => boolean) => notas.filter((x) => x.a && filtro(x.a)).map((x) => x.t);
  const cats: CategoriaHistoria[] = [];
  const esencial = notas.find((x) => x.t.tipo === "ESENCIAL");
  if (esencial) cats.push({ clave: "esencial", nombre: "Lo esencial hoy", tarjetas: [esencial.t] });
  cats.push({ clave: "tabasco", nombre: "Hoy en Tabasco", tarjetas: de((a) => a.cobertura === "TABASCO") });
  cats.push({ clave: "pais", nombre: "Hoy en el país", tarjetas: de((a) => a.cobertura === "NACIONAL") });
  cats.push({ clave: "congreso", nombre: "Congreso", tarjetas: de((a) => a.seccion?.slug === "congresos") });
  cats.push({ clave: "2027", nombre: "Rumbo a 2027", tarjetas: de((a) => a.seccion?.slug === "elecciones-2027") });
  // Un círculo por cada tema con 3 tarjetas o más en el día.
  const conteo = new Map<string, { nombre: string; n: number }>();
  for (const x of notas) for (const t of x.a?.tags ?? []) conteo.set(t.slug, { nombre: t.nombre, n: (conteo.get(t.slug)?.n ?? 0) + 1 });
  for (const [slug, { nombre, n }] of [...conteo].sort((a, b) => b[1].n - a[1].n)) {
    if (n >= 3) cats.push({ clave: `tema-${slug}`, nombre, tarjetas: de((a) => a.tags.some((t) => t.slug === slug)) });
  }
  return cats.filter((c) => c.tarjetas.length > 0);
}

/** Archivo de un día (/historias/[fecha]): todas sus tarjetas de notas, aunque ya hayan caducado. */
export async function cargarArchivo(fecha: string, db: PrismaClient = prisma): Promise<TarjetaHistoria[] | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  const h = await db.story.findFirst({
    where: { fecha: new Date(`${fecha}T00:00:00Z`), deletedAt: null },
    select: { tarjetas: { where: { deletedAt: null, tipo: "NOTA" }, orderBy: [{ orden: "asc" }, { createdAt: "asc" }], select: SELECT } },
  });
  if (!h) return null;
  return h.tarjetas.flatMap((f) => {
    const t = aTarjeta(f);
    return t ? [t] : [];
  });
}

/** Para la portada: vigentes, con un minuto de caché (caducan por hora, no solo al publicar). */
export const historiasVigentes = enCache(() => cargarHistorias(), "historias", 60);
