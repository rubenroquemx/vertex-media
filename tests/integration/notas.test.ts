import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { crearServicioNotas, ErrorNota, compararInstantaneas, type Instantanea } from "@/server/notas/servicio";
import { PermisoDenegado } from "@/server/permisos";
import { buscarCanibalizacion } from "@/server/notas/seo";
import { hayBase, prismaPruebas, vaciar } from "./ayuda";

const DOC = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "El pleno aprobó la reforma con 25 votos." }] }],
};

describe.skipIf(!hayBase)("notas (integración)", () => {
  const prisma = hayBase ? prismaPruebas() : (undefined as never);
  let reloj: number;
  let auditoria: string[];
  let revalidadas: string[];
  let avisadas: string[];
  let ids: { admin: string; editor: string; redactor: string; seccion: string; seccion2: string; tag: string; imagen: string };

  const servicio = () =>
    crearServicioNotas({
      prisma,
      auditar: async (e) => {
        auditoria.push(e.accion);
      },
      alPublicar: (r) => {
        revalidadas.push(...r);
      },
      avisarBuscadores: (r) => {
        avisadas.push(...r);
      },
      ahora: () => new Date(reloj),
    });

  const admin = () => ({ id: ids.admin, rol: "ADMIN" as const });
  const editor = () => ({ id: ids.editor, rol: "EDITOR" as const });
  const redactor = () => ({ id: ids.redactor, rol: "REDACTOR" as const });

  const completa = () => ({
    titular: "El Congreso de Tabasco aprueba la reforma electoral",
    bajada: "La votación fue de 25 a 10.",
    quePaso: "Se aprobó la reforma.",
    porQueImporta: "Cambia las reglas para 2027.",
    palabraClave: "reforma electoral Tabasco",
    queSigue: "Se publicará en el Periódico Oficial.",
    cuerpo: DOC,
    cobertura: "TABASCO" as const,
    tipo: "INFORMACION" as const,
    seccionId: ids.seccion,
    imagenId: ids.imagen,
    tagIds: [ids.tag],
    // Fase 2: un bloque infográfico y, con un texto tan corto, marcada como Breve (10.5).
    bloques: [{ tipo: "puntosClave" as const, puntos: ["Se aprobó", "25 a favor", "Va al Periódico Oficial"] }],
    esBreve: true,
  });

  beforeEach(async () => {
    await vaciar(prisma);
    reloj = Date.UTC(2026, 10, 30, 18, 0, 0);
    auditoria = [];
    revalidadas = [];
    avisadas = [];
    const u = (rol: "ADMIN" | "EDITOR" | "REDACTOR") =>
      prisma.user.create({ data: { email: `${rol}@x.test`, nombre: rol, slug: rol.toLowerCase(), rol } });
    const [a, e, r] = await Promise.all([u("ADMIN"), u("EDITOR"), u("REDACTOR")]);
    const s = await prisma.section.create({ data: { nombre: "Congresos", slug: "congresos" } });
    const s2 = await prisma.section.create({ data: { nombre: "Elecciones 2027", slug: "elecciones-2027" } });
    const t = await prisma.tag.create({ data: { nombre: "Congreso de Tabasco", slug: "congreso-de-tabasco", tipo: "INSTITUCION" } });
    const m = await prisma.media.create({
      data: { archivo: "abc", alt: "Pleno", credito: "Foto: Congreso", ancho: 1600, alto: 900, origen: "OFICIAL" },
    });
    ids = { admin: a.id, editor: e.id, redactor: r.id, seccion: s.id, seccion2: s2.id, tag: t.id, imagen: m.id };
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("flujo: borrador → revisión → publicada, con revisión en cada paso", async () => {
    const notas = servicio();
    const id = await notas.crear(redactor());
    const { version, slug } = await notas.guardar(redactor(), id, completa(), { versionEsperada: 1, manual: true });
    expect(slug).toBe("congreso-tabasco-aprueba-reforma-electoral");
    await notas.enviarARevision(redactor(), id);

    // El REDACTOR no puede publicar, aunque llame directo al servidor.
    await expect(notas.publicar(redactor(), id)).rejects.toBeInstanceOf(PermisoDenegado);

    await notas.publicar(editor(), id);
    const n = await notas.cargar(id);
    expect(n.estado).toBe("PUBLICADA");
    expect(n.publicadaEn?.getTime()).toBe(reloj);
    expect(version).toBe(2);
    const revs = await notas.revisiones(id);
    expect(revs.map((r) => r.motivo)).toEqual(["Publicada", "Enviada a revisión", "Guardado manual"]);
    expect(auditoria).toContain("nota.publicada");
    expect(revalidadas).toContain("/congresos/congreso-tabasco-aprueba-reforma-electoral");
  });

  it("SEO (12.2): se guarda limpio, queda en el historial y sin palabra clave no se publica", async () => {
    const notas = servicio();
    const id = await notas.crear(editor());
    await notas.guardar(
      editor(),
      id,
      { ...completa(), palabraClave: "", seoTitulo: "Reforma electoral: <b>Tabasco</b>", palabrasSecundarias: ["Congreso", " ", "Congreso"] },
      { versionEsperada: 1, manual: true },
    );
    let n = await notas.cargar(id);
    expect(n.seoTitulo).toBe("Reforma electoral: Tabasco");
    expect(n.palabrasSecundarias).toEqual(["Congreso"]);
    const error = await notas.publicar(editor(), id).catch((e: ErrorNota) => e);
    expect((error as ErrorNota).checklist?.find((p) => p.clave === "seo")?.ok).toBe(false);

    await notas.guardar(editor(), id, completa(), { versionEsperada: 2, manual: true });
    await notas.publicar(editor(), id);
    n = await notas.cargar(id);
    expect(n.palabraClave).toBe("reforma electoral Tabasco");
    expect(n.seoTitulo).toBeNull();
    const revs = await notas.revisiones(id);
    const cambios = compararInstantaneas(revs.at(-1)!.snapshot as unknown as Instantanea, revs[1]!.snapshot as unknown as Instantanea);
    expect(cambios.map((c) => c.campo)).toEqual(expect.arrayContaining(["Título SEO", "Palabra clave"]));
  });

  it("canibalización: otra nota publicada en 30 días con la misma palabra clave, sin importar acentos", async () => {
    const notas = servicio();
    const id = await notas.crear(editor());
    await notas.guardar(editor(), id, { ...completa(), palabraClave: "Reforma Electoral Tabasco" }, { versionEsperada: 1, manual: true });
    await notas.publicar(editor(), id);
    const otra = await notas.crear(editor());
    const encontrada = await buscarCanibalizacion(prisma, otra, "reforma electoral tabásco", new Date(reloj));
    expect(encontrada?.ruta).toBe("/congresos/congreso-tabasco-aprueba-reforma-electoral");
    expect(await buscarCanibalizacion(prisma, id, "reforma electoral tabasco", new Date(reloj))).toBeNull();
    expect(await buscarCanibalizacion(prisma, otra, "reforma electoral tabasco", new Date(reloj + 31 * 86_400_000))).toBeNull();
  });

  it("IndexNow (14.4): avisa al publicar, actualizar y retirar; una Breve nueva no se avisa", async () => {
    const notas = servicio();
    const breve = await notas.crear(editor());
    await notas.guardar(editor(), breve, completa(), { versionEsperada: 1, manual: true });
    await notas.publicar(editor(), breve);
    expect(avisadas).toEqual([]);

    const larga = await notas.crear(editor());
    await notas.guardar(editor(), larga, { ...completa(), titular: "Otra nota sobre el Congreso", esBreve: false }, { versionEsperada: 1, manual: true });
    await prisma.article.update({ where: { id: larga }, data: { palabrasPropias: 400 } });
    await notas.publicar(editor(), larga);
    expect(avisadas).toEqual(["/congresos/otra-nota-congreso"]);

    avisadas = [];
    await notas.guardar(editor(), breve, completa(), {
      versionEsperada: (await notas.cargar(breve)).version,
      manual: true,
      cambioPublicado: { tipo: "actualizacion" },
    });
    expect(avisadas).toEqual(["/congresos/congreso-tabasco-aprueba-reforma-electoral"]);
    avisadas = [];
    await notas.retirar(editor(), breve, "Prueba");
    expect(avisadas).toEqual(["/congresos/congreso-tabasco-aprueba-reforma-electoral"]);
  });

  it("el autoguardado no crea revisiones y detecta conflictos", async () => {
    const notas = servicio();
    const id = await notas.crear(editor());
    await notas.guardar(editor(), id, completa(), { versionEsperada: 1, manual: false });
    expect(await notas.revisiones(id)).toHaveLength(0);
    await expect(notas.guardar(admin(), id, completa(), { versionEsperada: 1, manual: false })).rejects.toMatchObject({
      codigo: "conflicto",
    });
  });

  it("no se publica con el checklist en rojo", async () => {
    const notas = servicio();
    const id = await notas.crear(editor());
    await notas.guardar(editor(), id, { ...completa(), bajada: "", cuerpo: DOC }, { versionEsperada: 1, manual: true });
    const error = await notas.publicar(editor(), id).catch((e: ErrorNota) => e);
    expect(error).toBeInstanceOf(ErrorNota);
    expect((error as ErrorNota).checklist?.find((p) => p.clave === "bajada")?.ok).toBe(false);
    expect((await notas.cargar(id)).estado).toBe("BORRADOR");
  });

  it("el REDACTOR no edita notas ajenas ni publicadas", async () => {
    const notas = servicio();
    const ajena = await notas.crear(editor());
    await expect(notas.guardar(redactor(), ajena, completa(), { versionEsperada: 1, manual: true })).rejects.toBeInstanceOf(
      PermisoDenegado,
    );
    const propia = await notas.crear(redactor());
    await notas.guardar(redactor(), propia, completa(), { versionEsperada: 1, manual: true });
    await notas.publicar(editor(), propia);
    const v = (await notas.cargar(propia)).version;
    await expect(notas.guardar(redactor(), propia, completa(), { versionEsperada: v, manual: true })).rejects.toBeInstanceOf(
      PermisoDenegado,
    );
  });

  it("programar publica a su hora (± 1 min) desde el worker", async () => {
    const notas = servicio();
    const id = await notas.crear(editor());
    await notas.guardar(editor(), id, completa(), { versionEsperada: 1, manual: true });
    await expect(notas.programar(editor(), id, new Date(reloj + 30_000))).rejects.toBeInstanceOf(ErrorNota);
    const hora = new Date(reloj + 3600_000);
    await notas.programar(editor(), id, hora);
    reloj = hora.getTime() - 61_000;
    expect(await notas.publicarProgramadas()).toEqual([]);
    reloj = hora.getTime() + 30_000;
    expect(await notas.publicarProgramadas()).toEqual([id]);
    const n = await notas.cargar(id);
    expect(n.estado).toBe("PUBLICADA");
    expect(Math.abs(n.publicadaEn!.getTime() - hora.getTime())).toBeLessThanOrEqual(60_000);
  });

  it("corrección pública: exige texto, cambia la hora de actualización y queda en el historial", async () => {
    const notas = servicio();
    const id = await notas.crear(editor());
    await notas.guardar(editor(), id, completa(), { versionEsperada: 1, manual: true });
    await notas.publicar(editor(), id);
    let v = (await notas.cargar(id)).version;
    await expect(notas.guardar(editor(), id, completa(), { versionEsperada: v, manual: false })).rejects.toMatchObject({
      codigo: "estado",
    });
    await expect(
      notas.guardar(editor(), id, completa(), { versionEsperada: v, manual: true, cambioPublicado: { tipo: "correccion", texto: " " } }),
    ).rejects.toBeInstanceOf(ErrorNota);

    reloj += 3600_000;
    const corregida = { ...completa(), bajada: "La votación fue de 24 a 11." };
    await notas.guardar(editor(), id, corregida, {
      versionEsperada: v,
      manual: true,
      cambioPublicado: { tipo: "correccion", texto: "La votación fue de 24 a 11, no de 25 a 10." },
    });
    const n = await notas.cargar(id);
    expect(n.actualizadaEn?.getTime()).toBe(reloj);
    const publica = await prisma.articleRevision.findMany({ where: { articleId: id, esCorreccionPublica: true } });
    expect(publica.map((r) => r.textoCorreccion)).toEqual(["La votación fue de 24 a 11, no de 25 a 10."]);
    expect(auditoria).toContain("nota.correccion");

    // Actualización simple: no aparece como corrección
    v = n.version;
    await notas.guardar(editor(), id, corregida, { versionEsperada: v, manual: true, cambioPublicado: { tipo: "actualizacion" } });
    expect(await prisma.articleRevision.count({ where: { articleId: id, esCorreccionPublica: true } })).toBe(1);
  });

  it("el slug queda fijo al publicar; cambiar la sección crea una redirección 301", async () => {
    const notas = servicio();
    const id = await notas.crear(editor());
    await notas.guardar(editor(), id, completa(), { versionEsperada: 1, manual: true });
    await notas.publicar(editor(), id);
    const v = (await notas.cargar(id)).version;
    await notas.guardar(
      editor(),
      id,
      { ...completa(), titular: "Otro titular completamente distinto", seccionId: ids.seccion2 },
      { versionEsperada: v, manual: true, cambioPublicado: { tipo: "actualizacion" } },
    );
    const n = await notas.cargar(id);
    expect(n.slug).toBe("congreso-tabasco-aprueba-reforma-electoral");
    const r = await prisma.redirect.findUnique({ where: { origen: "/congresos/congreso-tabasco-aprueba-reforma-electoral" } });
    expect(r).toMatchObject({ destino: "/elecciones-2027/congreso-tabasco-aprueba-reforma-electoral", codigo: 301 });
  });

  it("retirar exige motivo y deja la nota RETIRADA", async () => {
    const notas = servicio();
    const id = await notas.crear(editor());
    await notas.guardar(editor(), id, completa(), { versionEsperada: 1, manual: true });
    await notas.publicar(editor(), id);
    await expect(notas.retirar(editor(), id, "")).rejects.toBeInstanceOf(ErrorNota);
    await expect(notas.retirar(redactor(), id, "x")).rejects.toBeInstanceOf(PermisoDenegado);
    await notas.retirar(editor(), id, "Información no confirmada");
    const n = await notas.cargar(id);
    expect(n.estado).toBe("RETIRADA");
    expect(n.motivoRetiro).toBe("Información no confirmada");
  });

  it("restaurar una versión anterior crea una revisión nueva", async () => {
    const notas = servicio();
    const id = await notas.crear(editor());
    await notas.guardar(editor(), id, completa(), { versionEsperada: 1, manual: true });
    await notas.guardar(editor(), id, { ...completa(), bajada: "Cambiada" }, { versionEsperada: 2, manual: true });
    const revs = await notas.revisiones(id);
    const cambios = compararInstantaneas(revs[1]!.snapshot as unknown as Instantanea, revs[0]!.snapshot as unknown as Instantanea);
    expect(cambios).toEqual([{ campo: "Bajada", antes: "La votación fue de 25 a 10.", despues: "Cambiada" }]);
    await notas.restaurar(editor(), id, 1);
    expect((await notas.cargar(id)).bajada).toBe("La votación fue de 25 a 10.");
    expect((await notas.revisiones(id))[0]!.motivo).toBe("Restaurada la versión 1");
  });

  it("limpia HTML de los campos de texto y rechaza nodos desconocidos en el cuerpo", async () => {
    const notas = servicio();
    const id = await notas.crear(editor());
    await notas.guardar(editor(), id, { ...completa(), titular: "<img src=x onerror=alert(1)>Titular" }, { versionEsperada: 1, manual: true });
    expect((await notas.cargar(id)).titular).toBe("Titular");
    await expect(
      notas.guardar(editor(), id, { ...completa(), cuerpo: { type: "doc", content: [{ type: "script" }] } as never }, { versionEsperada: 2, manual: true }),
    ).rejects.toThrow();
  });
});
