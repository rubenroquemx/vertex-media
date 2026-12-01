/**
 * Datos semilla (SPEC 4, DECISIONES D5, D10, D15). Se puede correr varias veces sin duplicar.
 * Usa DATABASE_URL_MIGRATE si existe (dueño de las tablas) o DATABASE_URL.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { slugSimple } from "../src/lib/slug";
import { generarToken, sha256 } from "../src/server/crypto/tokens";

const url = process.env.DATABASE_URL_MIGRATE ?? process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL_MIGRATE o DATABASE_URL");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

export const MUNICIPIOS_TABASCO = [
  "Balancán", "Cárdenas", "Centla", "Centro", "Comalcalco", "Cunduacán", "Emiliano Zapata",
  "Huimanguillo", "Jalapa", "Jalpa de Méndez", "Jonuta", "Macuspana", "Nacajuca", "Paraíso",
  "Tacotalpa", "Teapa", "Tenosique",
] as const;

const SECCIONES = ["Congresos", "Elecciones 2027", "Verificamos", "Opinión", "Datos"];

// Páginas de 14.1 que se editan desde el panel (equipo y correcciones las arma el sistema).
const PAGINAS: Array<[slug: string, titulo: string]> = [
  ["quienes-somos", "Quiénes somos"],
  ["contacto", "Contacto"],
  ["politica-editorial", "Política editorial"],
  ["como-verificamos", "Cómo verificamos"],
  ["aviso-de-privacidad", "Aviso de privacidad"],
  ["terminos-y-condiciones", "Términos y condiciones"],
  ["cookies", "Política de cookies"],
  ["publicidad", "Publicidad"],
];

const AJUSTES: Record<string, unknown> = {
  nombreMedio: "Vertex",
  topeNotasIaDia: 30,
  topeNotasIaEditorDia: 15,
  topeBrevesPorcentaje: 30,
  redes: {},
};

const HORAS_INVITACION = 72;

async function main() {
  for (const nombre of MUNICIPIOS_TABASCO) {
    const slug = slugSimple(nombre);
    await prisma.tag.upsert({
      where: { slug },
      update: {},
      create: { nombre, slug, tipo: "MUNICIPIO" },
    });
  }

  for (const [orden, nombre] of SECCIONES.entries()) {
    const slug = slugSimple(nombre);
    await prisma.section.upsert({
      where: { slug },
      update: {},
      create: { nombre, slug, orden },
    });
  }

  for (const [slug, titulo] of PAGINAS) {
    await prisma.page.upsert({ where: { slug }, update: {}, create: { slug, titulo } });
  }

  for (const [clave, valor] of Object.entries(AJUSTES)) {
    await prisma.setting.upsert({
      where: { clave },
      update: {},
      create: { clave, valor: valor as object },
    });
  }

  await crearAdminInicial();
  console.log("Semilla lista: 17 municipios, secciones, páginas y ajustes.");
}

async function crearAdminInicial() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) {
    console.log("ADMIN_EMAIL vacío: no se crea el ADMIN inicial.");
    return;
  }
  const existente = await prisma.user.findUnique({ where: { email } });
  if (existente?.passwordHash) {
    console.log("El ADMIN inicial ya tiene contraseña; no se genera invitación.");
    return;
  }
  const admin =
    existente ??
    (await prisma.user.create({
      data: { email, nombre: "Administrador", slug: `admin-${generarToken(4).toLowerCase()}`, rol: "ADMIN" },
    }));

  // Invalida invitaciones anteriores y genera una nueva de un solo uso.
  await prisma.invitation.updateMany({
    where: { userId: admin.id, usadaEn: null },
    data: { usadaEn: new Date() },
  });
  const token = generarToken();
  await prisma.invitation.create({
    data: {
      userId: admin.id,
      tokenHash: sha256(token),
      expiraEn: new Date(Date.now() + HORAS_INVITACION * 3600_000),
    },
  });
  const sitio = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  console.log(
    `\nInvitación del ADMIN (${email}), válida ${HORAS_INVITACION} h y de un solo uso:\n${sitio}/admin/invitacion/${token}\n`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
