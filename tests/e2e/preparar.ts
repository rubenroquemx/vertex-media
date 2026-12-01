/**
 * Prepara la base de datos para las pruebas de punta a punta: un ADMIN y un REDACTOR con
 * contraseña conocida (y TOTP conocido para el ADMIN), una sección y una etiqueta.
 * Solo se ejecuta contra una base de pruebas (E2E_DATABASE_URL); nunca contra producción.
 */
import "dotenv/config";
import { crearPrisma } from "../../src/server/prisma-cliente";
import { hashContrasena } from "../../src/server/auth/password";
import { cifrar } from "../../src/server/crypto/cifrado";

export const E2E = {
  admin: { email: "admin-e2e@vertex.test", password: "pozol frio con cacao 2026" },
  redactor: { email: "redactor-e2e@vertex.test", password: "tamal de chipilin y chaya" },
  totp: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
};

export default async function preparar() {
  const url = process.env.E2E_DATABASE_URL;
  const clave = process.env.ENCRYPTION_KEY;
  if (!url || !clave) throw new Error("Faltan E2E_DATABASE_URL y ENCRYPTION_KEY (usa una base de pruebas).");
  if (/vertexapp\.org|prod/i.test(url)) throw new Error("E2E_DATABASE_URL parece de producción.");
  const prisma = crearPrisma(url);
  try {
    await prisma.$executeRawUnsafe(
      `TRUNCATE "AuditLog","Invitation","PasswordResetToken","RecoveryCode","TrustedDevice","Session","ArticleRevision","ArticleSource","_TagsNota","Article","Media","Redirect","User" CASCADE`,
    );
    await prisma.user.create({
      data: {
        email: E2E.admin.email,
        nombre: "Admin E2E",
        slug: "admin-e2e",
        rol: "ADMIN",
        passwordHash: await hashContrasena(E2E.admin.password),
        totpSecret: cifrar(E2E.totp, clave),
        totpActivadoEn: new Date(),
      },
    });
    await prisma.user.create({
      data: {
        email: E2E.redactor.email,
        nombre: "Redactora E2E",
        slug: "redactora-e2e",
        rol: "REDACTOR",
        passwordHash: await hashContrasena(E2E.redactor.password),
      },
    });
    await prisma.section.upsert({ where: { slug: "congresos" }, update: {}, create: { nombre: "Congresos", slug: "congresos" } });
    await prisma.tag.upsert({
      where: { slug: "congreso-de-tabasco" },
      update: { deletedAt: null },
      create: { nombre: "Congreso de Tabasco", slug: "congreso-de-tabasco", tipo: "INSTITUCION" },
    });
  } finally {
    await prisma.$disconnect();
  }
}
