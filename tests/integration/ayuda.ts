import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Pruebas de integración contra una base PostgreSQL real (TEST_DATABASE_URL, con las migraciones
 * aplicadas). Si la variable no existe, se omiten. NUNCA apuntes TEST_DATABASE_URL a producción:
 * cada prueba vacía las tablas.
 */
export const URL_PRUEBAS = process.env.TEST_DATABASE_URL;
export const hayBase = Boolean(URL_PRUEBAS);

export function prismaPruebas(): PrismaClient {
  if (!URL_PRUEBAS) throw new Error("Falta TEST_DATABASE_URL");
  if (/vertexapp\.org|produccion|prod/i.test(URL_PRUEBAS)) throw new Error("TEST_DATABASE_URL parece de producción");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: URL_PRUEBAS }) });
}

const TABLAS = [
  "AuditLog", "Invitation", "PasswordResetToken", "RecoveryCode", "TrustedDevice", "Session",
  "ArticleFeedback", "PollVote", "Poll", "AdCreative", "AdSlot", "VertexCta", "StoryCard", "Story", "CoverageLean", "ArticleSource", "ArticleRevision", "AiJob", "_TagsNota", "_EtiquetasMedia",
  "Article", "Media", "Tag", "Section", "FeedItem", "Cluster", "Source", "Subscriber", "Page",
  "GlossaryTerm", "Redirect", "Setting", "User",
];

export async function vaciar(prisma: PrismaClient) {
  await prisma.$executeRawUnsafe(`TRUNCATE ${TABLAS.map((t) => `"${t}"`).join(", ")} CASCADE`);
}
