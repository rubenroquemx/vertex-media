import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { crearServicioNotas, type DatosGuardar } from "@/server/notas/servicio";
import { diaDeHistoria, fijarEsencial, moverTarjeta, quitarTarjeta, sincronizarHistoria } from "@/server/historias-sync";
import { cargarArchivo, cargarHistorias, titularCorto } from "@/server/historias";
import { hayBase, prismaPruebas, vaciar } from "./ayuda";

/** Historias del día (SPEC 10.2). */
describe.skipIf(!hayBase)("historias del día (integración)", () => {
  const prisma = hayBase ? prismaPruebas() : (undefined as never);
  let reloj: number;
  let ids: { editor: string; congresos: string; elecciones: string; tema: string; imagen: string };
  const notas = () => crearServicioNotas({ prisma, auditar: async () => {}, ahora: () => new Date(reloj) });
  const editor = () => ({ id: ids.editor, rol: "EDITOR" as const });

  const datos = (extra: Partial<DatosGuardar> = {}): DatosGuardar => ({
    titular: `Nota ${Math.random().toString(36).slice(2, 8)}`,
    bajada: "B.",
    quePaso: "Q.",
    porQueImporta: "P.",
    palabraClave: "nota de prueba",
    queSigue: "S.",
    cuerpo: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Texto breve." }] }] },
    cobertura: "TABASCO",
    tipo: "OPINION",
    seccionId: ids.congresos,
    imagenId: ids.imagen,
    tagIds: [ids.tema],
    esBreve: true,
    incluirEnHistorias: true,
    ...extra,
  });

  async function publicar(extra: Partial<DatosGuardar> = {}) {
    const s = notas();
    const id = await s.crear(editor());
    await s.guardar(editor(), id, datos(extra), { versionEsperada: 1, manual: true });
    await prisma.setting.upsert({ where: { clave: "topeBrevesPorcentaje" }, update: { valor: 100 }, create: { clave: "topeBrevesPorcentaje", valor: 100 } });
    await s.publicar(editor(), id);
    return id;
  }

  beforeEach(async () => {
    await vaciar(prisma);
    reloj = Date.UTC(2026, 11, 1, 18, 0, 0);
    const e = await prisma.user.create({ data: { email: "e@x.test", nombre: "E", slug: "e", rol: "EDITOR" } });
    const c = await prisma.section.create({ data: { nombre: "Congresos", slug: "congresos" } });
    const el = await prisma.section.create({ data: { nombre: "Elecciones 2027", slug: "elecciones-2027" } });
    const t = await prisma.tag.create({ data: { nombre: "Presupuesto", slug: "presupuesto", tipo: "TEMA" } });
    const m = await prisma.media.create({ data: { archivo: "x", alt: "A", credito: "C", ancho: 1600, alto: 900, origen: "PROPIA" } });
    ids = { editor: e.id, congresos: c.id, elecciones: el.id, tema: t.id, imagen: m.id };
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("publicar con la casilla crea la tarjeta del día; sin la casilla, no", async () => {
    const con = await publicar();
    await publicar({ incluirEnHistorias: false });
    const tarjetas = await prisma.storyCard.findMany({ include: { story: true } });
    expect(tarjetas.map((t) => t.articleId)).toEqual([con]);
    expect(tarjetas[0]!.caducaEn.toISOString()).toBe(new Date(reloj + 86_400_000).toISOString());
    expect(tarjetas[0]!.story.fecha.toISOString().slice(0, 10)).toBe("2026-12-01");
  });

  it("categorías: Tabasco, país, Congreso, Rumbo a 2027 y un tema con 3 tarjetas", async () => {
    await publicar({ tituloCorto: "Corto 1" });
    await publicar({ cobertura: "NACIONAL" });
    await publicar({ seccionId: ids.elecciones });
    const cats = await cargarHistorias(prisma, new Date(reloj + 60_000));
    expect(cats.map((c) => [c.clave, c.tarjetas.length])).toEqual([
      ["tabasco", 2],
      ["pais", 1],
      ["congreso", 2],
      ["2027", 1],
      ["tema-presupuesto", 3],
    ]);
    expect(cats[0]!.tarjetas[0]!.titular).toBe("Corto 1");
  });

  it("a las 24 horas caduca y queda en el archivo; retirar la nota la quita", async () => {
    const id = await publicar();
    expect(await cargarHistorias(prisma, new Date(reloj + 86_400_000 + 1))).toEqual([]);
    expect((await cargarArchivo("2026-12-01", prisma))!.map((t) => t.notaId)).toEqual([id]);
    await notas().retirar(editor(), id, "Prueba");
    expect(await cargarHistorias(prisma, new Date(reloj + 1000))).toEqual([]);
  });

  it("el editor reordena, quita y fija Lo esencial hoy al inicio", async () => {
    const a = await publicar();
    const b = await publicar();
    const [ta, tb] = await Promise.all([
      prisma.storyCard.findFirstOrThrow({ where: { articleId: a } }),
      prisma.storyCard.findFirstOrThrow({ where: { articleId: b } }),
    ]);
    await moverTarjeta(prisma, tb.id, -1, new Date(reloj));
    let cats = await cargarHistorias(prisma, new Date(reloj));
    expect(cats.find((c) => c.clave === "tabasco")!.tarjetas.map((t) => t.notaId)).toEqual([b, a]);
    await fijarEsencial(prisma, true, new Date(reloj));
    cats = await cargarHistorias(prisma, new Date(reloj));
    expect(cats[0]!.clave).toBe("esencial");
    await quitarTarjeta(prisma, ta.id, new Date(reloj));
    await fijarEsencial(prisma, false, new Date(reloj));
    cats = await cargarHistorias(prisma, new Date(reloj));
    expect(cats.map((c) => c.clave)).toEqual(["tabasco", "congreso"]);
    // Quitada a mano: la casilla de la nota se desmarca y guardarla no la revive.
    expect((await prisma.article.findUniqueOrThrow({ where: { id: a } })).incluirEnHistorias).toBe(false);
    await sincronizarHistoria(prisma, a, new Date(reloj));
    expect((await prisma.storyCard.findFirstOrThrow({ where: { articleId: a } })).deletedAt).not.toBeNull();
  });

  it("titular corto: máximo 90 caracteres y el día se cuenta en hora de CDMX", () => {
    expect(titularCorto({ titular: "x".repeat(120), tituloCorto: null })).toHaveLength(90);
    // 1 de diciembre a las 23:30 de CDMX = 2 de diciembre en UTC
    expect(diaDeHistoria(new Date("2026-12-02T05:30:00Z")).toISOString().slice(0, 10)).toBe("2026-12-01");
  });
});
