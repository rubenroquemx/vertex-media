import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { crearServicioNotas, ErrorNota, type DatosGuardar } from "@/server/notas/servicio";
import { guardarUtil, votar } from "@/server/portal/interaccion";
import { hayBase, prismaPruebas, vaciar } from "./ayuda";

/** La nota de la Fase 2: Lectura de Vertex, bloques, fuentes con enfoque, Breves, pregunta rápida y "¿Te fue útil?". */

const parrafos = (n: number) => ({
  type: "doc",
  content: Array.from({ length: n }, () => ({
    type: "paragraph",
    content: [{ type: "text", text: "El pleno del Congreso aprobó la reforma con veinticinco votos a favor y diez en contra." }],
  })),
});

describe.skipIf(!hayBase)("nota de la Fase 2 (integración)", () => {
  const prisma = hayBase ? prismaPruebas() : (undefined as never);
  let reloj: number;
  let ids: { editor: string; seccion: string; tag: string; imagen: string };
  const notas = () => crearServicioNotas({ prisma, auditar: async () => {}, ahora: () => new Date(reloj) });
  const editor = () => ({ id: ids.editor, rol: "EDITOR" as const });

  const datos = (extra: Record<string, unknown> = {}): DatosGuardar => ({
    titular: `Nota de prueba ${Math.random().toString(36).slice(2, 8)}`,
    bajada: "Bajada.",
    quePaso: "Se aprobó.",
    porQueImporta: "Cambia las reglas.",
    palabraClave: "reforma electoral Tabasco",
    queSigue: "Publicación.",
    cuerpo: parrafos(25),
    cobertura: "TABASCO" as const,
    tipo: "INFORMACION" as const,
    seccionId: ids.seccion,
    imagenId: ids.imagen,
    tagIds: [ids.tag],
    bloques: [{ tipo: "puntosClave", puntos: ["Uno", "Dos", "Tres"] }],
    ...extra,
  }) as DatosGuardar;

  async function publicada(extra: Record<string, unknown> = {}) {
    const s = notas();
    const id = await s.crear(editor());
    await s.guardar(editor(), id, datos(extra), { versionEsperada: 1, manual: true });
    await s.publicar(editor(), id);
    return id;
  }

  beforeEach(async () => {
    await vaciar(prisma);
    reloj = Date.UTC(2026, 11, 1, 18, 0, 0);
    const e = await prisma.user.create({ data: { email: "e@x.test", nombre: "E", slug: "e", rol: "EDITOR" } });
    const s = await prisma.section.create({ data: { nombre: "Congresos", slug: "congresos" } });
    const t = await prisma.tag.create({ data: { nombre: "Congreso", slug: "congreso", tipo: "INSTITUCION" } });
    const m = await prisma.media.create({ data: { archivo: "x", alt: "Pleno", credito: "Foto: X", ancho: 1600, alto: 900, origen: "PROPIA" } });
    ids = { editor: e.id, seccion: s.id, tag: t.id, imagen: m.id };
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("guarda la lectura, cuenta palabras propias y limpia HTML de los bloques", async () => {
    const s = notas();
    const id = await s.crear(editor());
    await s.guardar(
      editor(),
      id,
      datos({
        impactoTabasco: 4,
        impactoNacional: 1,
        gruposAfectados: ["bolsillo", "congreso"],
        queFaltaSaber: "Si subirá la tarifa.",
        bloques: [{ tipo: "puntosClave", puntos: ["<b>Uno</b><script>x</script>", "Dos", "Tres"] }],
      }),
      { versionEsperada: 1, manual: true },
    );
    const n = await prisma.article.findUniqueOrThrow({ where: { id } });
    expect([n.impactoTabasco, n.impactoNacional, n.gruposAfectados, n.queFaltaSaber]).toEqual([4, 1, ["bolsillo", "congreso"], "Si subirá la tarifa."]);
    expect(n.palabrasPropias).toBe(25 * 16);
    expect((n.bloques as Array<{ puntos: string[] }>)[0]!.puntos[0]).toBe("Uno");
    // La revisión guarda los bloques (SPEC 10.5).
    const rev = await prisma.articleRevision.findFirstOrThrow({ where: { articleId: id } });
    expect((rev.snapshot as { bloques: unknown[] }).bloques).toHaveLength(1);
  });

  it("rechaza grupos que no existen y más de 4", async () => {
    const s = notas();
    const id = await s.crear(editor());
    await expect(s.guardar(editor(), id, datos({ gruposAfectados: ["marte"] }), { versionEsperada: 1, manual: true })).rejects.toThrow();
    await expect(
      s.guardar(editor(), id, datos({ gruposAfectados: ["bolsillo", "campo", "congreso", "empresas", "seguridad"] }), {
        versionEsperada: 1,
        manual: true,
      }),
    ).rejects.toThrow();
  });

  it("fuentes con enfoque: se crean, se actualizan y se quitan", async () => {
    const s = notas();
    const id = await s.crear(editor());
    const fuentes = [
      { url: "https://a.mx/1", medio: "A", enfoque: "FAVORABLE", justificacion: "Destaca al gobierno" },
      { url: "https://b.mx/1", medio: "B", enfoque: "CRITICO", justificacion: "Cuestiona el gasto" },
      { url: "https://c.mx/1", medio: "C" },
    ];
    const r = await s.guardar(editor(), id, datos({ fuentes }), { versionEsperada: 1, manual: true });
    const creadas = await prisma.articleSource.findMany({ where: { articleId: id }, include: { enfoque: true }, orderBy: { medio: "asc" } });
    expect(creadas.map((f) => [f.medio, f.enfoque?.enfoque ?? null])).toEqual([
      ["A", "FAVORABLE"],
      ["B", "CRITICO"],
      ["C", null],
    ]);
    // Quitar B y cambiar el enfoque de A
    const [a, , c] = creadas;
    await s.guardar(
      editor(),
      id,
      datos({
        fuentes: [
          { id: a!.id, url: a!.url, medio: "A", enfoque: "NEUTRAL", justificacion: "" },
          { id: c!.id, url: c!.url, medio: "C", enfoque: null },
        ],
      }),
      { versionEsperada: r.version, manual: true },
    );
    const despues = await prisma.articleSource.findMany({ where: { articleId: id }, include: { enfoque: true }, orderBy: { medio: "asc" } });
    expect(despues.map((f) => [f.medio, f.enfoque?.enfoque ?? null])).toEqual([
      ["A", "NEUTRAL"],
      ["C", null],
    ]);
    expect(await prisma.coverageLean.count()).toBe(1);
  });

  it("no acepta fuentes con direcciones que no son web", async () => {
    const s = notas();
    const id = await s.crear(editor());
    await expect(
      s.guardar(editor(), id, datos({ fuentes: [{ url: "javascript:alert(1)", medio: "X" }] }), { versionEsperada: 1, manual: true }),
    ).rejects.toThrow();
  });

  it("sin bloque infográfico una nota de Información no se publica; menos de 300 palabras exige Breve", async () => {
    const s = notas();
    const id = await s.crear(editor());
    await s.guardar(editor(), id, datos({ bloques: [] }), { versionEsperada: 1, manual: true });
    await expect(s.publicar(editor(), id)).rejects.toBeInstanceOf(ErrorNota);
    const id2 = await s.crear(editor());
    await s.guardar(editor(), id2, datos({ cuerpo: parrafos(2) }), { versionEsperada: 1, manual: true });
    await expect(s.publicar(editor(), id2)).rejects.toThrow("checklist");
  });

  it("tope de Breves del día: la primera pasa; luego, máximo 30% de lo publicado", async () => {
    await publicada({ cuerpo: parrafos(2), esBreve: true });
    // 1 breve de 1: la segunda breve daría 2 de 2.
    await expect(publicada({ cuerpo: parrafos(2), esBreve: true })).rejects.toThrow(/tope de Breves/);
    // Con más notas completas publicadas, vuelve a haber espacio (2 de 7 ≤ 30%).
    for (let i = 0; i < 5; i++) await publicada();
    await expect(publicada({ cuerpo: parrafos(2), esBreve: true })).resolves.toBeTruthy();
  });

  it("pregunta rápida: un voto por lector y resultados al votar", async () => {
    const id = await publicada();
    const p = await prisma.poll.create({ data: { articleId: id, pregunta: "¿Te afecta?", opciones: ["Sí", "No"] } });
    const r1 = await votar({ pregunta: p.id, opcion: 0 }, "huella-1", prisma);
    const r2 = await votar({ pregunta: p.id, opcion: 1 }, "huella-1", prisma);
    const r3 = await votar({ pregunta: p.id, opcion: 1 }, "huella-2", prisma);
    expect(r1.ok && r1.resultados.total).toBe(1);
    expect(r2.ok && r2.repetido).toBe(true);
    expect(r3.ok && r3.resultados.opciones.map((o) => o.votos)).toEqual([1, 1]);
    expect(await votar({ pregunta: p.id, opcion: 5 }, "huella-3", prisma)).toEqual({ ok: false });
  });

  it("pregunta rápida desde el editor: se crea, con votos no cambian sus opciones y se puede quitar", async () => {
    const s = notas();
    const id = await s.crear(editor());
    const p = { pregunta: "¿Te afecta el corte de agua?", opciones: ["Sí", "No"] };
    let v = (await s.guardar(editor(), id, datos({ pregunta: p }), { versionEsperada: 1, manual: true })).version;
    const poll = await prisma.poll.findFirstOrThrow({ where: { articleId: id, activa: true } });
    await s.publicar(editor(), id);
    v = (await s.cargar(id)).version;
    expect((await votar({ pregunta: poll.id, opcion: 0 }, "h", prisma)).ok).toBe(true);
    const cambio = { tipo: "actualizacion" as const };
    // Cambiar el texto de la pregunta sí se puede; las opciones, no.
    v = (await s.guardar(editor(), id, datos({ pregunta: { ...p, pregunta: "¿Te afectó el corte de agua?" } }), { versionEsperada: v, manual: true, cambioPublicado: cambio })).version;
    await expect(
      s.guardar(editor(), id, datos({ pregunta: { ...p, opciones: ["Sí", "No", "No sé"] } }), { versionEsperada: v, manual: true, cambioPublicado: cambio }),
    ).rejects.toThrow(/ya tiene votos/);
    await s.guardar(editor(), id, datos({ pregunta: null }), { versionEsperada: v, manual: true, cambioPublicado: cambio });
    expect(await prisma.poll.count({ where: { articleId: id, activa: true } })).toBe(0);
  });

  it("¿Te fue útil?: solo en notas publicadas; el comentario solo se guarda al responder No", async () => {
    const id = await publicada();
    expect(await guardarUtil({ nota: id, util: true, comentario: "ignorado" }, prisma)).toBe(true);
    expect(await guardarUtil({ nota: id, util: false, comentario: "<i>Faltó</i> el monto" }, prisma)).toBe(true);
    const r = await prisma.articleFeedback.findMany({ where: { articleId: id }, orderBy: { createdAt: "asc" } });
    expect(r.map((x) => [x.util, x.comentario])).toEqual([
      [true, null],
      [false, "Faltó el monto"],
    ]);
    const borrador = await notas().crear(editor());
    expect(await guardarUtil({ nota: borrador, util: true, comentario: "" }, prisma)).toBe(false);
  });
});
