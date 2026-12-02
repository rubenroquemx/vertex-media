import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { imagenPublica, type ImagenPublica } from "@/lib/imagenes";
import type { AnuncioVigente, AvisoVertex } from "@/lib/publicidad";
import { prisma } from "@/server/db";
import { redis } from "@/server/redis";
import { enCache } from "./cache";

/** Publicidad (10.6) y avisos Vertex (10.7) para el portal. Fechas en texto ISO (van al caché). */

export interface AnuncioPublico extends AnuncioVigente {
  imagen: ImagenPublica | null;
  urlDestino: string | null;
  alt: string;
  adsenseSlot: string | null;
  pagadoPor: string | null;
}

export async function cargarAnuncios(db: PrismaClient = prisma, ahora = new Date()): Promise<AnuncioPublico[]> {
  const filas = await db.adCreative.findMany({
    where: { activo: true, deletedAt: null, slot: { activo: true, deletedAt: null }, OR: [{ fin: null }, { fin: { gt: ahora } }] },
    include: { slot: { select: { clave: true } }, media: { select: { variantes: true, ancho: true, alto: true, alt: true, credito: true, pieDeFoto: true } } },
  });
  return filas.flatMap((f) => {
    const imagen = f.media ? imagenPublica(f.media, 970) : null;
    if (f.tipo !== "ADSENSE" && (!imagen || !f.urlDestino)) return [];
    if (f.tipo === "ADSENSE" && !f.adsenseSlot) return [];
    return [
      {
        id: f.id,
        espacio: f.slot.clave,
        tipo: f.tipo,
        version: f.version,
        cobertura: f.cobertura,
        seccionesExcluidas: f.seccionesExcluidas,
        inicio: f.inicio?.toISOString() ?? null,
        fin: f.fin?.toISOString() ?? null,
        creado: f.createdAt.toISOString(),
        imagen,
        urlDestino: f.urlDestino,
        alt: f.alt ?? "",
        adsenseSlot: f.adsenseSlot,
        pagadoPor: f.pagadoPor,
      },
    ];
  });
}

export const anunciosVigentes = enCache(() => cargarAnuncios(), "anuncios", 120);

export async function cargarAvisos(db: PrismaClient = prisma): Promise<AvisoVertex[]> {
  const filas = await db.vertexCta.findMany({
    where: { activo: true, deletedAt: null },
    include: { tag: { select: { slug: true } }, section: { select: { slug: true } } },
  });
  return filas.flatMap((a) => {
    const valor = a.coincidencia === "SECCION" ? a.section?.slug : a.tag?.slug;
    return valor ? [{ id: a.id, coincidencia: a.coincidencia, valor, texto: a.texto, textoBoton: a.textoBoton, url: a.url, prioridad: a.prioridad }] : [];
  });
}

export const avisosVigentes = enCache(() => cargarAvisos(), "avisos", 300);

/** Impresiones y clics de cada anuncio de imagen (10.6), sin cookies ni datos personales. */
export async function registrarAnuncio(id: string, accion: "ver" | "clic") {
  await redis.hincrby(`anuncio:${id}`, accion, 1);
  await redis.expire(`anuncio:${id}`, 400 * 86_400);
}

export async function estadisticasAnuncios(ids: string[]): Promise<Record<string, { ver: number; clic: number }>> {
  const r: Record<string, { ver: number; clic: number }> = {};
  for (const id of ids) {
    try {
      const h = await redis.hgetall(`anuncio:${id}`);
      r[id] = { ver: Number(h.ver ?? 0), clic: Number(h.clic ?? 0) };
    } catch {
      r[id] = { ver: 0, clic: 0 };
    }
  }
  return r;
}
