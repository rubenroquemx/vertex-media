import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cambiarPuntoFocal, carpetaMedia, guardarImagen } from "@/server/media/servicio";
import { buscarFototeca, guardarEtiquetasFoto, sugerenciasPorEtiquetas } from "@/server/media/fototeca";
import { hayBase, prismaPruebas, vaciar } from "./ayuda";

/** Fototeca (SPEC 12.6): subida con recortes y datos de la cámara, punto focal, etiquetas y búsqueda. */
describe.skipIf(!hayBase)("fototeca (integración)", () => {
  const prisma = hayBase ? prismaPruebas() : (undefined as never);
  let auditoria: string[];
  const deps = () => ({
    db: prisma,
    auditar: async (e: { accion: string }) => {
      auditoria.push(e.accion);
    },
  });
  let ids: { autor: string; otro: string; tema: string; persona: string };

  const foto = (color: string, exif?: Record<string, string>) => {
    const s = sharp({ create: { width: 1600, height: 900, channels: 3, background: color } });
    return (exif ? s.withExif({ IFD0: exif }) : s).jpeg().toBuffer();
  };

  beforeEach(async () => {
    await vaciar(prisma);
    auditoria = [];
    const [a, o] = await Promise.all([
      prisma.user.create({ data: { email: "a@x.test", nombre: "A", slug: "a", rol: "REDACTOR" } }),
      prisma.user.create({ data: { email: "o@x.test", nombre: "O", slug: "o", rol: "REDACTOR" } }),
    ]);
    const tema = await prisma.tag.create({ data: { nombre: "Congreso", slug: "congreso", tipo: "INSTITUCION" } });
    const persona = await prisma.tag.create({ data: { nombre: "Laura Méndez", slug: "laura-mendez", tipo: "PERSONA" } });
    ids = { autor: a.id, otro: o.id, tema: tema.id, persona: persona.id };
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("al subir: variantes, recortes y crédito propuesto con el autor de la cámara", async () => {
    const m = await guardarImagen(ids.autor, await foto("#1f5662", { Artist: "Ana Perez", ImageDescription: "Pleno" }), { alt: "", credito: "", origen: "PROPIA" }, deps());
    expect(m.credito).toBe("Foto: Ana Perez");
    expect(m.pieDeFoto).toBe("Pleno");
    expect(m.autor).toBe("Ana Perez");
    const recortes = m.recortes as Record<string, { webp: Array<{ ancho: number; ruta: string }> }>;
    expect(Object.keys(recortes).sort()).toEqual(["16x9", "1x1", "4x3", "9x16", "og"]);
    const og = await readFile(path.join(carpetaMedia(), m.archivo, "og-1200.webp"));
    expect(await sharp(og).metadata()).toMatchObject({ width: 1200, height: 630 });
    // La copia limpia para volver a recortar existe y no trae metadatos.
    const fuente = await sharp(await readFile(path.join(carpetaMedia(), m.archivo, "fuente.webp"))).metadata();
    expect(fuente.exif).toBeUndefined();
    expect(auditoria).toEqual(["media.subida"]);
  });

  it("punto focal: lo cambia quien la subió o un editor, y vuelve a generar los recortes", async () => {
    const m = await guardarImagen(ids.autor, await foto("#333"), { alt: "x", credito: "y", origen: "PROPIA" }, deps());
    await expect(cambiarPuntoFocal({ id: ids.otro, esEditor: false }, m.id, { x: 0.1, y: 0.2 }, deps())).rejects.toThrow("No puedes");
    await cambiarPuntoFocal({ id: ids.autor, esEditor: false }, m.id, { x: 0.1, y: 0.2 }, deps());
    expect((await prisma.media.findUniqueOrThrow({ where: { id: m.id } })).puntoFocal).toEqual({ x: 0.1, y: 0.2 });
    await cambiarPuntoFocal({ id: ids.otro, esEditor: true }, m.id, { x: 0.9, y: 0.9 }, deps());
    expect(auditoria.filter((a) => a === "media.editada")).toHaveLength(2);
  });

  it("etiquetas y sugerencias: más etiquetas en común primero", async () => {
    const [m1, m2, m3] = await Promise.all(
      ["#111", "#222", "#444"].map(async (c) => guardarImagen(ids.autor, await foto(c), { alt: `Foto ${c}`, credito: "z", origen: "PROPIA" }, deps())),
    );
    await guardarEtiquetasFoto({ id: ids.autor, esEditor: false }, m1!.id, [ids.tema], prisma);
    await guardarEtiquetasFoto({ id: ids.autor, esEditor: false }, m2!.id, [ids.tema, ids.persona], prisma);
    await expect(guardarEtiquetasFoto({ id: ids.otro, esEditor: false }, m3!.id, [ids.tema], prisma)).rejects.toThrow("No puedes");
    const s = await sugerenciasPorEtiquetas([ids.tema, ids.persona], 6, prisma);
    expect(s.map((x) => x.id)).toEqual([m2!.id, m1!.id]);
    expect(s[0]!.etiquetas.map((t) => t.nombre)).toEqual(["Congreso", "Laura Méndez"]);
  });

  it("búsqueda por texto, etiqueta y usos", async () => {
    const m = await guardarImagen(ids.autor, await foto("#555"), { alt: "Pleno del Congreso", credito: "Foto: Vertex", origen: "PROPIA" }, deps());
    await guardarImagen(ids.autor, await foto("#666"), { alt: "Mercado", credito: "Foto: Vertex", origen: "PROPIA" }, deps());
    await guardarEtiquetasFoto({ id: ids.autor, esEditor: true }, m.id, [ids.tema], prisma);
    const sec = await prisma.section.create({ data: { nombre: "S", slug: "s" } });
    for (let i = 0; i < 3; i++) {
      await prisma.article.create({
        data: { titular: `N${i}`, slug: `n${i}`, autorId: ids.autor, seccionId: sec.id, imagenId: m.id, estado: "PUBLICADA", publicadaEn: new Date() },
      });
    }
    const r = await buscarFototeca({ q: "pleno" }, prisma);
    expect(r.fotos.map((f) => f.alt)).toEqual(["Pleno del Congreso"]);
    expect(r.fotos[0]).toMatchObject({ usos: 3, usosMes: 3 });
    expect((await buscarFototeca({ etiqueta: "congreso" }, prisma)).total).toBe(1);
    expect((await buscarFototeca({ q: "congreso" }, prisma)).total).toBe(1);
    expect((await buscarFototeca({}, prisma)).total).toBe(2);
  });
});
