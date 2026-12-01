import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/server/env";
import { perezoso } from "@/server/perezoso";
import { crearPrisma } from "@/server/prisma-cliente";

// Un solo cliente por proceso (en desarrollo sobrevive a la recarga en vivo).
const global = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient = perezoso(() => {
  global.prisma ??= crearPrisma(env().DATABASE_URL);
  return global.prisma;
});
