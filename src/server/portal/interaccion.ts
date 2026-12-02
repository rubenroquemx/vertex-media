import "server-only";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { soloTexto } from "@/server/seguridad/limpiar";

/** "¿Te fue útil?" y la pregunta rápida (SPEC 10.1). Solo sobre notas publicadas. */

export const esquemaUtil = z.object({
  nota: z.uuid(),
  util: z.boolean(),
  comentario: z.string().trim().max(500).optional().default(""),
});

export async function guardarUtil(datos: z.infer<typeof esquemaUtil>, db: PrismaClient = prisma): Promise<boolean> {
  const n = await db.article.findFirst({ where: { id: datos.nota, estado: "PUBLICADA", deletedAt: null }, select: { id: true } });
  if (!n) return false;
  await db.articleFeedback.create({
    data: {
      articleId: n.id,
      util: datos.util,
      // El comentario solo se pide al responder "No" (qué faltó).
      comentario: !datos.util && datos.comentario ? soloTexto(datos.comentario).slice(0, 500) : null,
    },
  });
  return true;
}

export const esquemaVoto = z.object({ pregunta: z.uuid(), opcion: z.number().int().min(0).max(9) });

export interface Resultados {
  pregunta: string;
  opciones: Array<{ texto: string; votos: number }>;
  total: number;
}

export async function resultadosPregunta(pollId: string, db: PrismaClient = prisma): Promise<Resultados | null> {
  const p = await db.poll.findFirst({
    where: { id: pollId, deletedAt: null, article: { estado: "PUBLICADA", deletedAt: null } },
    select: { pregunta: true, opciones: true },
  });
  if (!p || !Array.isArray(p.opciones)) return null;
  const conteo = await db.pollVote.groupBy({ by: ["opcion"], where: { pollId, deletedAt: null }, _count: { _all: true } });
  const porOpcion = new Map(conteo.map((c) => [c.opcion, c._count._all]));
  const opciones = (p.opciones as unknown[]).map((t, i) => ({ texto: String(t), votos: porOpcion.get(i) ?? 0 }));
  return { pregunta: p.pregunta, opciones, total: opciones.reduce((a, o) => a + o.votos, 0) };
}

/** Un voto por lector y pregunta (huella hasheada). Regresa los resultados para mostrarlos al votar. */
export async function votar(
  datos: z.infer<typeof esquemaVoto>,
  huella: string,
  db: PrismaClient = prisma,
): Promise<{ ok: true; resultados: Resultados; repetido: boolean } | { ok: false }> {
  const p = await db.poll.findFirst({
    where: { id: datos.pregunta, activa: true, deletedAt: null, article: { estado: "PUBLICADA", deletedAt: null } },
    select: { id: true, opciones: true },
  });
  if (!p || !Array.isArray(p.opciones) || datos.opcion >= p.opciones.length) return { ok: false };
  let repetido = false;
  try {
    await db.pollVote.create({ data: { pollId: p.id, opcion: datos.opcion, huella } });
  } catch (e) {
    if (typeof e === "object" && e && "code" in e && e.code === "P2002") repetido = true;
    else throw e;
  }
  const resultados = await resultadosPregunta(p.id, db);
  return resultados ? { ok: true, resultados, repetido } : { ok: false };
}
