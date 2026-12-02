import type { Redis } from "ioredis";
import { LLAVE_PENDIENTES, type ColaIndexNow } from "@/lib/seo/indexnow";

/** Cola de avisos de IndexNow en Redis (un conjunto: la misma URL no se avisa dos veces en el mismo minuto). */
export function colaIndexNow(redis: Redis): ColaIndexNow {
  return {
    async agregar(urls) {
      if (urls.length) await redis.sadd(LLAVE_PENDIENTES, ...urls);
    },
    async sacar(max) {
      return (await redis.spop(LLAVE_PENDIENTES, max)) ?? [];
    },
  };
}

/** Rutas del portal a URLs absolutas. */
export const urlsDe = (sitio: string, rutas: string[]) => rutas.map((r) => new URL(r, `${sitio.replace(/\/$/, "")}/`).toString());
