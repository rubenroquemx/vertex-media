import "server-only";
import { Redis } from "ioredis";
import { env } from "@/server/env";
import type { Kv } from "@/server/kv";
import type { AlmacenContadores } from "@/server/seguridad/limites";
import { perezoso } from "@/server/perezoso";

const global = globalThis as unknown as { redis?: Redis };

export const redis: Redis = perezoso(() => {
  global.redis ??= new Redis(env().REDIS_URL, { maxRetriesPerRequest: 3 });
  return global.redis;
});

export const kvRedis: Kv = {
  get: (llave) => redis.get(llave),
  async set(llave, valor, ttlSeg) {
    await redis.set(llave, valor, "EX", ttlSeg);
  },
  async setSiNoExiste(llave, valor, ttlSeg) {
    return (await redis.set(llave, valor, "EX", ttlSeg, "NX")) === "OK";
  },
  async del(llave) {
    await redis.del(llave);
  },
  async incr(llave, ttlSeg) {
    const valor = await redis.incr(llave);
    if (valor === 1) await redis.expire(llave, ttlSeg);
    return valor;
  },
};

export const almacenRedis: AlmacenContadores = {
  async incrementar(llave, ventanaSeg) {
    const valor = await redis.incr(llave);
    if (valor === 1) {
      await redis.expire(llave, ventanaSeg);
      return { valor, restanteSeg: ventanaSeg };
    }
    const ttl = await redis.ttl(llave);
    return { valor, restanteSeg: ttl > 0 ? ttl : ventanaSeg };
  },
  async borrar(llave) {
    await redis.del(llave);
  },
};
