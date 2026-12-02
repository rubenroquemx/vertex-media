import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { aLocalCdmx } from "@/lib/fechas";

/**
 * Historias del día (SPEC 10.2): cada nota publicada con "Incluir en historias" crea su tarjeta, que caduca a las
 * 24 h. El editor reordena, quita y fija "Lo esencial hoy" al inicio. Sin "server-only": también lo usa el worker
 * al publicar notas programadas.
 */

const DIA_MS = 86_400_000;
export const TITULO_CORTO_MAX = 90;

type Db = PrismaClient | Prisma.TransactionClient;

/** Día de CDMX como fecha de la base (DATE): "2026-12-01" → 2026-12-01T00:00:00Z. */
export function diaDeHistoria(t: Date): Date {
  return new Date(`${aLocalCdmx(t).slice(0, 10)}T00:00:00Z`);
}

async function historiaDelDia(db: Db, t: Date) {
  const fecha = diaDeHistoria(t);
  return db.story.upsert({ where: { fecha }, update: { deletedAt: null }, create: { fecha } });
}

/** Crea, actualiza o quita la tarjeta de una nota según su estado y la casilla "Incluir en historias". */
export async function sincronizarHistoria(db: Db, articleId: string, ahora = new Date()) {
  const n = await db.article.findUnique({
    where: { id: articleId },
    select: { estado: true, incluirEnHistorias: true, publicadaEn: true, deletedAt: true },
  });
  const vigente =
    n && !n.deletedAt && n.estado === "PUBLICADA" && n.incluirEnHistorias && n.publicadaEn && ahora.getTime() - n.publicadaEn.getTime() < DIA_MS;
  if (!vigente) {
    await db.storyCard.updateMany({ where: { articleId, deletedAt: null, caducaEn: { gt: ahora } }, data: { deletedAt: ahora } });
    return;
  }
  const historia = await historiaDelDia(db, n.publicadaEn!);
  const existente = await db.storyCard.findUnique({ where: { storyId_articleId: { storyId: historia.id, articleId } } });
  if (existente) {
    if (existente.deletedAt) await db.storyCard.update({ where: { id: existente.id }, data: { deletedAt: null } });
    return;
  }
  const ultima = await db.storyCard.findFirst({ where: { storyId: historia.id }, orderBy: { orden: "desc" }, select: { orden: true } });
  await db.storyCard.create({
    data: { storyId: historia.id, articleId, tipo: "NOTA", orden: (ultima?.orden ?? 0) + 1, caducaEn: new Date(n.publicadaEn!.getTime() + DIA_MS) },
  });
}

/** Fija (o quita) la tarjeta "Lo esencial hoy" al inicio de las historias de hoy. */
export async function fijarEsencial(db: Db, fijar: boolean, ahora = new Date()) {
  const historia = await historiaDelDia(db, ahora);
  const actual = await db.storyCard.findFirst({ where: { storyId: historia.id, tipo: "ESENCIAL" } });
  if (!fijar) {
    if (actual) await db.storyCard.update({ where: { id: actual.id }, data: { deletedAt: ahora } });
    return;
  }
  const caducaEn = new Date(ahora.getTime() + DIA_MS);
  if (actual) await db.storyCard.update({ where: { id: actual.id }, data: { deletedAt: null, caducaEn, orden: -1 } });
  else await db.storyCard.create({ data: { storyId: historia.id, tipo: "ESENCIAL", orden: -1, caducaEn } });
}

/** Mueve una tarjeta un lugar antes o después entre las vigentes. */
export async function moverTarjeta(db: PrismaClient, id: string, direccion: -1 | 1, ahora = new Date()) {
  const lista = await db.storyCard.findMany({
    where: { deletedAt: null, caducaEn: { gt: ahora }, tipo: "NOTA" },
    orderBy: [{ orden: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const i = lista.findIndex((t) => t.id === id);
  const j = i + direccion;
  if (i < 0 || j < 0 || j >= lista.length) return;
  const nuevo = [...lista];
  [nuevo[i], nuevo[j]] = [nuevo[j]!, nuevo[i]!];
  await db.$transaction(nuevo.map((t, k) => db.storyCard.update({ where: { id: t.id }, data: { orden: k + 1 } })));
}

/** Quita la tarjeta y desmarca "Incluir en historias" en la nota, para que no vuelva al guardarla. */
export async function quitarTarjeta(db: PrismaClient, id: string, ahora = new Date()) {
  const t = await db.storyCard.findUnique({ where: { id }, select: { articleId: true } });
  await db.storyCard.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: ahora } });
  if (t?.articleId) await db.article.update({ where: { id: t.articleId }, data: { incluirEnHistorias: false } });
}
