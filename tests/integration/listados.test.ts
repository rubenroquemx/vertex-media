import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cargarBusqueda, cargarNotas, cargarSugerencias } from "@/server/portal/listados";
import { hayBase, prismaPruebas, vaciar } from "./ayuda";

/** Listados del portal (SPEC 10): filtros, solo notas publicadas, paginación y búsqueda sin acentos. */
describe.skipIf(!hayBase)("listados del portal (integración)", () => {
  const prisma = hayBase ? prismaPruebas() : (undefined as never);

  beforeAll(async () => {
    await vaciar(prisma);
    const autor = await prisma.user.create({ data: { email: "a@x.test", nombre: "Ana", slug: "ana", rol: "EDITOR" } });
    const otro = await prisma.user.create({ data: { email: "b@x.test", nombre: "Beto", slug: "beto", rol: "EDITOR" } });
    const congresos = await prisma.section.create({ data: { nombre: "Congresos", slug: "congresos" } });
    const opinion = await prisma.section.create({ data: { nombre: "Opinión", slug: "opinion" } });
    const centro = await prisma.tag.create({ data: { nombre: "Centro", slug: "centro", tipo: "MUNICIPIO" } });
    const tema = await prisma.tag.create({ data: { nombre: "Elección judicial", slug: "eleccion-judicial", tipo: "TEMA" } });
    const base = Date.UTC(2026, 11, 1, 12);
    const crear = (i: number, extra: Record<string, unknown>) =>
      prisma.article.create({
        data: {
          titular: `Nota ${i}`,
          slug: `nota-${i}`,
          autorId: autor.id,
          seccionId: congresos.id,
          estado: "PUBLICADA",
          publicadaEn: new Date(base - i * 3600_000),
          cobertura: "NACIONAL",
          ...extra,
        },
      });
    // 23 nacionales en Congresos (para paginar)
    for (let i = 0; i < 23; i++) await crear(i, {});
    await crear(30, { titular: "Cabildo de Centro aprueba la elección de agentes", cobertura: "TABASCO", municipioId: centro.id, tags: { connect: [{ id: tema.id }] } });
    await crear(31, { titular: "Columna sobre la reforma", seccionId: opinion.id, autorId: otro.id });
    await crear(32, { titular: "Borrador sobre la elección judicial", estado: "BORRADOR", publicadaEn: null, tags: { connect: [{ id: tema.id }] } });
    await crear(33, { titular: "Nota retirada sobre la elección", estado: "RETIRADA", tags: { connect: [{ id: tema.id }] } });
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("pagina de 20 en 20, de la más reciente a la más antigua", async () => {
    const p1 = await cargarNotas({ cobertura: "NACIONAL", seccion: "congresos" }, 1, prisma);
    const p2 = await cargarNotas({ cobertura: "NACIONAL", seccion: "congresos" }, 2, prisma);
    expect([p1.total, p1.paginas, p1.notas.length, p2.notas.length]).toEqual([23, 2, 20, 3]);
    expect(p1.notas[0]!.titular).toBe("Nota 0");
    expect(p1.notas[0]!.ruta).toBe("/congresos/nota-0");
  });

  it("filtra por municipio, tema, sección y autor; nunca muestra borradores ni retiradas", async () => {
    expect((await cargarNotas({ municipio: "centro" }, 1, prisma)).notas.map((n) => n.titular)).toEqual([
      "Cabildo de Centro aprueba la elección de agentes",
    ]);
    expect((await cargarNotas({ tema: "eleccion-judicial" }, 1, prisma)).total).toBe(1);
    expect((await cargarNotas({ seccion: "opinion" }, 1, prisma)).total).toBe(1);
    expect((await cargarNotas({ autor: "beto" }, 1, prisma)).notas[0]!.titular).toBe("Columna sobre la reforma");
  });

  it("la búsqueda ignora acentos, encuentra plurales y solo devuelve publicadas", async () => {
    const r = await cargarBusqueda("eleccion", 1, prisma);
    expect(r.notas.map((n) => n.titular)).toEqual(["Cabildo de Centro aprueba la elección de agentes"]);
    expect((await cargarBusqueda("cabildos", 1, prisma)).total).toBe(1);
    expect((await cargarBusqueda("   ", 1, prisma)).total).toBe(0);
    // Texto con símbolos de consulta no rompe nada (consulta parametrizada).
    expect((await cargarBusqueda("'; DROP TABLE \"Article\"; --", 1, prisma)).total).toBe(0);
  });

  it("autocompletado: etiquetas y titulares publicados", async () => {
    const s = await cargarSugerencias("elecc", prisma);
    expect(s).toEqual(
      expect.arrayContaining([
        { texto: "Elección judicial", ruta: "/tema/eleccion-judicial", tipo: "Tema" },
        { texto: "Cabildo de Centro aprueba la elección de agentes", ruta: "/congresos/nota-30", tipo: "Nota" },
      ]),
    );
    expect(s.some((x) => x.texto.startsWith("Borrador"))).toBe(false);
  });
});
