import "server-only";
import type { NodoTipTap } from "@/lib/notas/documento";
import { bloquesValidos } from "@/lib/notas/bloques";
import { imagenPublica } from "@/lib/imagenes";
import type { DatosPlantilla } from "@/components/nota/PlantillaNota";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { enCache } from "@/server/portal/cache";
import { aTarjeta, PUBLICADAS, SELECT_TARJETA, type Tarjeta } from "@/server/portal/tarjetas";

const INCLUIR = {
  autor: { select: { nombre: true, slug: true, cargo: true, foto: true } },
  editor: { select: { nombre: true } },
  seccion: { select: { nombre: true, slug: true } },
  municipio: { select: { nombre: true, slug: true } },
  imagen: true,
  tags: {
    where: { deletedAt: null },
    select: { id: true, nombre: true, slug: true, tipo: true, descripcion: true, cargo: true, foto: true },
    orderBy: { nombre: "asc" },
  },
  fuentes: {
    where: { deletedAt: null },
    orderBy: { createdAt: "asc" },
    select: { medio: true, url: true, queDatoAporta: true, enfoque: { select: { enfoque: true, justificacion: true } } },
  },
  polls: {
    where: { activa: true, deletedAt: null },
    take: 1,
    orderBy: { createdAt: "desc" },
    select: { id: true, pregunta: true, opciones: true },
  },
  revisiones: {
    where: { esCorreccionPublica: true },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, textoCorreccion: true },
  },
} satisfies Prisma.ArticleInclude;

type NotaConTodo = Prisma.ArticleGetPayload<{ include: typeof INCLUIR }>;

export function aPlantilla(n: NotaConTodo): DatosPlantilla {
  const opciones = Array.isArray(n.polls[0]?.opciones) ? (n.polls[0]!.opciones as unknown[]).filter((o) => typeof o === "string") : [];
  return {
    id: n.id,
    ruta: n.seccion ? `/${n.seccion.slug}/${n.slug}` : null,
    titular: n.titular,
    bajada: n.bajada,
    seo: {
      titulo: n.seoTitulo,
      descripcion: n.seoDescripcion,
      socialTitulo: n.socialTitulo,
      socialDescripcion: n.socialDescripcion,
      palabras: [n.palabraClave, ...n.palabrasSecundarias].filter((p): p is string => Boolean(p?.trim())),
    },
    cuerpo: n.cuerpo as unknown as NodoTipTap,
    cobertura: n.cobertura,
    tipo: n.tipo,
    esBreve: n.esBreve,
    seccion: n.seccion,
    municipio: n.municipio,
    autor: {
      nombre: n.autor.nombre,
      slug: n.autor.slug,
      cargo: n.autor.cargo,
      foto: imagenPublica(n.autor.foto, 200),
    },
    editor: n.editor?.nombre ?? null,
    publicadaEn: n.publicadaEn?.toISOString() ?? null,
    actualizadaEn: n.actualizadaEn?.toISOString() ?? null,
    tiempoLectura: n.tiempoLectura,
    iaUsada: n.iaUsada,
    imagen: imagenPublica(n.imagen, 1200, "16x9"),
    // Imagen para redes de 1200×630 (14.3): el recorte "og" si existe.
    imagenSocial: imagenPublica(n.imagen, 1200, "og"),
    imagenesSchema: [
      ...new Set(
        (["16x9", "4x3", "1x1"] as const).flatMap((r) => {
          const i = imagenPublica(n.imagen, 1200, r);
          return i ? [i.src] : [];
        }),
      ),
    ],
    lectura: {
      porQueImporta: n.porQueImporta,
      quePaso: n.quePaso,
      queSigue: n.queSigue,
      queFaltaSaber: n.queFaltaSaber,
      impactoTabasco: n.impactoTabasco,
      impactoNacional: n.impactoNacional,
      gruposAfectados: n.gruposAfectados,
      municipio: n.municipio?.nombre ?? null,
      enfoques: n.fuentes.flatMap((f) =>
        f.enfoque ? [{ medio: f.medio, url: f.url, enfoque: f.enfoque.enfoque, justificacion: f.enfoque.justificacion }] : [],
      ),
    },
    bloques: bloquesValidos(n.bloques),
    fuentes: n.fuentes.map((f) => ({ medio: f.medio, url: f.url, queDatoAporta: f.queDatoAporta })),
    metodo: n.metodo,
    etiquetas: n.tags
      .filter((t) => t.tipo !== "MUNICIPIO")
      .map((t) => ({
        id: t.id,
        nombre: t.nombre,
        slug: t.slug,
        tipo: t.tipo,
        descripcion: t.descripcion,
        cargo: t.cargo,
        foto: imagenPublica(t.foto, 200),
      })),
    pregunta: n.polls[0] && opciones.length >= 2 ? { id: n.polls[0].id, pregunta: n.polls[0].pregunta, opciones: opciones as string[] } : null,
    correcciones: n.revisiones.map((r) => ({ fecha: r.createdAt.toISOString(), texto: r.textoCorreccion ?? "" })),
  };
}

async function cargarNotaPublicada(seccion: string, slug: string) {
  const n = await prisma.article.findFirst({
    where: { slug, ...PUBLICADAS, seccion: { slug: seccion } },
    include: INCLUIR,
  });
  return n ? aPlantilla(n) : null;
}

/** Nota publicada por sección y slug (solo PUBLICADA: borradores y retiradas nunca se muestran aquí). */
export const notaPublicada = enCache(cargarNotaPublicada, "nota");

/** Cualquier nota por id, para la vista previa del panel (sin caché: el editor quiere ver lo último). */
export async function notaParaVistaPrevia(id: string) {
  const n = await prisma.article.findFirst({ where: { id, deletedAt: null }, include: INCLUIR });
  return n ? aPlantilla(n) : null;
}

export interface Relacionadas {
  /** Nota previa del mismo tema: va como enlace de contexto después del 3.er párrafo (10.1). */
  contexto: Tarjeta | null;
  /** Línea de tiempo del tema (columna derecha): notas con la misma etiqueta principal. */
  lineaTiempo: Tarjeta[];
  /** Siguiente nota del mismo tema (o la más reciente) para "Leer siguiente". */
  siguiente: Tarjeta | null;
  /** Sigue leyendo: mismo tema, la otra cobertura y un análisis. */
  sigueLeyendo: Array<{ porque: string; nota: Tarjeta }>;
}

async function cargarRelacionadas(id: string, tagIds: string[], cobertura: string | null): Promise<Relacionadas> {
  const base = { ...PUBLICADAS, NOT: { id } };
  const mismoTema = tagIds.length ? { ...base, tags: { some: { id: { in: tagIds } } } } : null;
  const [tema, otra, analisis, ultimas] = await Promise.all([
    mismoTema
      ? prisma.article.findMany({ where: mismoTema, orderBy: { publicadaEn: "desc" }, take: 6, select: SELECT_TARJETA })
      : Promise.resolve([]),
    cobertura
      ? prisma.article.findFirst({
          where: { ...base, cobertura: cobertura === "TABASCO" ? "NACIONAL" : "TABASCO" },
          orderBy: { publicadaEn: "desc" },
          select: SELECT_TARJETA,
        })
      : Promise.resolve(null),
    prisma.article.findFirst({ where: { ...base, tipo: "ANALISIS" }, orderBy: { publicadaEn: "desc" }, select: SELECT_TARJETA }),
    prisma.article.findMany({ where: base, orderBy: { publicadaEn: "desc" }, take: 1, select: SELECT_TARJETA }),
  ]);
  const t = tema.map(aTarjeta);
  const usadas = new Set<string>();
  const sigue: Array<{ porque: string; nota: Tarjeta }> = [];
  const agregar = (porque: string, n: Tarjeta | null | undefined) => {
    if (n && !usadas.has(n.id)) {
      usadas.add(n.id);
      sigue.push({ porque, nota: n });
    }
  };
  agregar("Del mismo tema", t[0]);
  agregar(cobertura === "TABASCO" ? "En el país" : "En Tabasco", otra ? aTarjeta(otra) : null);
  agregar("Para entender", analisis ? aTarjeta(analisis) : null);
  return {
    contexto: t[0] ?? null,
    lineaTiempo: t.slice(0, 5),
    siguiente: t[0] ?? (ultimas[0] ? aTarjeta(ultimas[0]) : null),
    sigueLeyendo: sigue,
  };
}

export const notasRelacionadas = enCache(cargarRelacionadas, "relacionadas");

/** Glosario emergente (10): términos que el ADMIN define. */
export const glosario = enCache(async () => {
  return prisma.glossaryTerm.findMany({
    where: { deletedAt: null },
    orderBy: { termino: "asc" },
    select: { termino: true, definicion: true, enlace: true },
  });
}, "glosario");

/** Registro público de correcciones (/correcciones), lo más reciente arriba. */
export const correccionesPublicas = enCache(cargarCorrecciones, "correcciones");

async function cargarCorrecciones(limite = 100) {
  const filas = await prisma.articleRevision.findMany({
    where: { esCorreccionPublica: true, article: PUBLICADAS },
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
