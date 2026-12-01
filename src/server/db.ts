import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/server/env";

// Un solo cliente por proceso (en desarrollo sobrevive a la recarga en vivo).
const global = globalThis as unknown as { prisma?: PrismaClient };

export function crearPrisma(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

export const prisma: PrismaClient = global.prisma ?? crearPrisma(env().DATABASE_URL);

if (process.env.NODE_ENV !== "production") global.prisma = prisma;
