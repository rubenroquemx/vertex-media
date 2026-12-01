import "server-only";
import { Redis } from "ioredis";
import { env } from "@/server/env";
import type { AlmacenContadores } from "@/server/seguridad/limites";

const global = globalThis as unknown as { redis?: Redis };

export const redis: Redis =
  global.redis ?? new Redis(env().REDIS_URL, { maxRetriesPerRequest: 3, lazyConnect: false });

if (process.env.NODE_ENV !== "production") global.redis = redis;

export const almacenRedis: AlmacenContadores = {
  async incrementar(llave, ventanaSeg) {
    const [[, valor], [, ttl]] = (await redis
      .multi()
      .incr(llave)
      .ttl(llave)
      .exec()) as [[null, number], [null, number]];
    let restanteSeg = ttl;
    if (ttl < 0) {
      await redis.expire(llave, ventanaSeg);
      restanteSeg = ventanaSeg;
    }
    return { valor, restanteSeg };
  },
  async borrar(llave) {
    await redis.del(llave);
  },
};
