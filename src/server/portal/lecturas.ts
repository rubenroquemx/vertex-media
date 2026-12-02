import "server-only";
import { prisma } from "@/server/db";
import { redis } from "@/server/redis";
import { enCache } from "./cache";
import { aTarjeta, PUBLICADAS, SELECT_TARJETA } from "./tarjetas";

/**
 * Contador propio de lecturas e interacciones en Redis (SPEC 10 y 10.1; PLAN-FASE-2 1.4): sin cookies ni datos
 * personales. Visitas por hora en conjuntos ordenados que caducan solos; "Lo más leído" suma las últimas 24 h.
 */

export const PUNTOS = [
  "escuchar",
  "guardar",
  "compartir",
  "glosario",
  "ficha",
  "contexto",
  "util",
  "pregunta",
  "seguir",
  "siguiente",
  "sigue_leyendo",
  "medios",
  "boletin",
  "historia",
  "historia_tarjeta",
  "historia_final",
  "historia_nota",
  "vertex",
] as const;
export type Punto = (typeof PUNTOS)[number];

const HORA_MS = 3_600_000;
const llaveHora = (t: number) => `vistas:h:${Math.floor(t / HORA_MS)}`;
const llaveDia = (t: number) => new Date(t).toISOString().slice(0, 10);

export async function registrarVista(articleId: string, ahora = Date.now()) {
  const llave = llaveHora(ahora);
  await redis.zincrby(llave, 1, articleId);
  await redis.expire(llave, 26 * 3600);
}

export async function registrarInteraccion(punto: Punto, articleId: string | null, ahora = Date.now()) {
  const dia = llaveDia(ahora);
  await redis.hincrby(`eventos:${dia}`, punto, 1);
  await redis.expire(`eventos:${dia}`, 40 * 86_400);
  if (articleId) {
    await redis.hincrby(`eventos:nota:${articleId}`, punto, 1);
    await redis.expire(`eventos:nota:${articleId}`, 90 * 86_400);
  }
}

/** Ids de las notas más vistas en las últimas 24 h, de mayor a menor. */
export async function idsMasLeidas(limite = 5, ahora = Date.now()): Promise<string[]> {
  const llaves = Array.from({ length: 24 }, (_, i) => llaveHora(ahora - i * HORA_MS));
  const r = (await redis.call("ZUNION", String(llaves.length), ...llaves, "WITHSCORES")) as string[];
  const pares: Array<[string, number]> = [];
  for (let i = 0; i < r.length; i += 2) pares.push([r[i]!, Number(r[i + 1])]);
  return pares
    .sort((a, b) => b[1] - a[1])
    .slice(0, limite * 3)
    .map(([id]) => id);
}

async function cargarMasLeidas(limite = 5) {
  let ids: string[] = [];
  try {
    ids = await idsMasLeidas(limite);
  } catch {
    // Sin Redis: "Lo más leído" se oculta, la nota sigue funcionando.
    return [];
  }
  if (!ids.length) return [];
  const filas = await prisma.article.findMany({ where: { ...PUBLICADAS, id: { in: ids } }, select: SELECT_TARJETA });
  const porId = new Map(filas.map((f) => [f.id, aTarjeta(f)]));
  return ids.flatMap((id) => (porId.has(id) ? [porId.get(id)!] : [])).slice(0, limite);
}

export const masLeidas = enCache(cargarMasLeidas, "mas-leidas", 300);
