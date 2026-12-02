/**
 * Datos semilla (SPEC 4, DECISIONES D5, D10, D15). Se puede correr varias veces sin duplicar.
 * Usa DATABASE_URL_MIGRATE si existe (dueño de las tablas) o DATABASE_URL.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { slugSimple } from "../src/lib/slug";
import { generarToken, sha256 } from "../src/server/crypto/tokens";
import { PAGINAS_FIJAS } from "../src/lib/paginas-iniciales";

const url = process.env.DATABASE_URL_MIGRATE ?? process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL_MIGRATE o DATABASE_URL");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

export const MUNICIPIOS_TABASCO = [
  "Balancán", "Cárdenas", "Centla", "Centro", "Comalcalco", "Cunduacán", "Emiliano Zapata",
  "Huimanguillo", "Jalapa", "Jalpa de Méndez", "Jonuta", "Macuspana", "Nacajuca", "Paraíso",
  "Tacotalpa", "Teapa", "Tenosique",
] as const;

const SECCIONES = ["Congresos", "Elecciones 2027", "Verificamos", "Opinión", "Datos"];

// Espacios de publicidad (10.6): vacíos hasta que el ADMIN los llene.
const ESPACIOS: Array<[clave: string, nombre: string, ubicacion: string, tamanos: string]> = [
  ["portada-superior", "Portada, arriba", "Portada, debajo de la nota principal", "970×250 escritorio · 320×100 móvil"],
  ["portada-medio", "Portada, en medio", "Portada, entre Lo último y Tu municipio", "728×90 · 300×250"],
  ["nota-cuerpo-1", "Nota, dentro del texto", "Nota, después del 3.er párrafo", "300×250 · fluido"],
  ["nota-cuerpo-2", "Nota, segundo en el texto", "Nota, después del 7.º párrafo (solo con 9 o más)", "300×250 · fluido"],
  ["nota-lateral", "Nota, columna derecha", "Nota, columna derecha en escritorio, fija al bajar", "300×600 · 300×250"],
  ["nota-final", "Nota, al final", "Nota, antes de Sigue leyendo", "728×90 · 300×250"],
  ["seccion-lista", "Listados", "Listados de sección, municipio y tema, cada 8 notas", "728×90 · 300×250"],
];

const AJUSTES: Record<string, unknown> = {
  nombreMedio: "Vertex",
  topeNotasIaDia: 30,
  topeNotasIaEditorDia: 15,
  topeBrevesPorcentaje: 30,
  redes: {},
  // Contacto (14.1) y ads.txt (10.6): se llenan en el panel.
  correoRedaccion: "",
  correoPublicidad: "",
  canalWhatsapp: "",
  verificacionFacebook: "",
  adsTxt: "",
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

  // Páginas de 14.1: borrador inicial con [FALTA: …]. Nunca pisa lo que ya se editó en el panel.
  for (const p of PAGINAS_FIJAS) {
    const actual = await prisma.page.findUnique({ where: { slug: p.slug } });
    const vacia = !actual || !Array.isArray((actual.cuerpo as { content?: unknown[] })?.content) || !(actual.cuerpo as { content: unknown[] }).content.length;
    if (!actual) await prisma.page.create({ data: { slug: p.slug, titulo: p.titulo, cuerpo: p.cuerpo as object } });
    else if (vacia) await prisma.page.update({ where: { slug: p.slug }, data: { cuerpo: p.cuerpo as object } });
  }

  // Pedido de Rubén (2 dic 2026, D65): publicar una sola vez las páginas sin datos pendientes. Si después alguna se
  // despublica en el panel, no se vuelve a publicar: la marca queda guardada en Setting.
  const MARCA_PUBLICACION = "paginasPublicadas-2026-12-02";
  if (!(await prisma.setting.findUnique({ where: { clave: MARCA_PUBLICACION } }))) {
    for (const slug of ["politica-editorial", "como-verificamos", "como-medimos", "cookies"]) {
      const actual = await prisma.page.findUnique({ where: { slug } });
      const texto = JSON.stringify(actual?.cuerpo ?? {});
      if (actual && !/\[(FALTA|VERIFICAR)/i.test(texto)) await prisma.page.update({ where: { slug }, data: { publicada: true } });
    }
    await prisma.setting.create({ data: { clave: MARCA_PUBLICACION, valor: true } });
  }

  for (const [clave, nombre, ubicacion, tamanos] of ESPACIOS) {
    await prisma.adSlot.upsert({ where: { clave }, update: {}, create: { clave, nombre, ubicacion, tamanos } });
  }

  for (const [clave, valor] of Object.entries(AJUSTES)) {
    await prisma.setting.upsert({
      where: { clave },
      update: {},
      create: { clave, valor: valor as object },
    });
  }

  // Pedido de Rubén (2 dic 2026, D66): correo de la redacción y de publicidad. Solo llena los vacíos; no pisa el panel.
  for (const clave of ["correoRedaccion", "correoPublicidad"]) {
    await prisma.setting.updateMany({ where: { clave, valor: { equals: "" } }, data: { valor: "media@vertexapp.org" } });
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
