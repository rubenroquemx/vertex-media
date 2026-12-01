import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/server/env";
import { perezoso } from "@/server/perezoso";

// Un solo cliente por proceso (en desarrollo sobrevive a la recarga en vivo).
const global = globalThis as unknown as { prisma?: PrismaClient };

export function crearPrisma(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

export const prisma: PrismaClient = perezoso(() => {
  global.prisma ??= crearPrisma(env().DATABASE_URL);
  return global.prisma;
});
