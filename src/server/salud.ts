import type { PrismaClient } from "@/generated/prisma/client";
import type { Redis } from "ioredis";

/**
 * Revisión de salud (13.2). Sin "server-only": la usan /api/salud y el worker.
 * Nunca regresa detalles técnicos: solo ok o falla y cuánto tardó.
 */

export interface EstadoComponente {
  ok: boolean;
  ms: number;
}

const LENTO_MS = 1000;

async function medir(fn: () => Promise<unknown>, limiteMs = 3000): Promise<EstadoComponente> {
  const inicio = performance.now();
  try {
    await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("tiempo")), limiteMs))]);
    const ms = Math.round(performance.now() - inicio);
    return { ok: ms <= LENTO_MS, ms };
  } catch {
    return { ok: false, ms: Math.round(performance.now() - inicio) };
  }
}

export async function revisarSalud(prisma: PrismaClient, redis: Redis) {
  const [baseDeDatos, cache] = await Promise.all([
    medir(() => prisma.$queryRaw`SELECT 1`),
    medir(() => redis.ping()),
  ]);
  return { ok: baseDeDatos.ok && cache.ok, baseDeDatos, redis: cache };
}

export const LLAVES_SALUD = {
  latidoWorker: "salud:worker:latido",
  ultimaPublicacion: "salud:worker:programadas",
  ultimoEstado: (componente: string) => `salud:ultimo-ok:${componente}`,
  alerta: (tipo: string) => `alerta:enviada:${tipo}`,
} as const;
