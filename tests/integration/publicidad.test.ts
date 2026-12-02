import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cargarAnuncios, cargarAvisos } from "@/server/portal/anuncios";
import { anunciosPara, elegirAviso } from "@/lib/publicidad";
import { hayBase, prismaPruebas, vaciar } from "./ayuda";

/** Publicidad (10.6) y avisos Vertex (10.7) desde la base. */
describe.skipIf(!hayBase)("publicidad y avisos (integración)", () => {
  const prisma = hayBase ? prismaPruebas() : (undefined as never);
  let ids: { slot: string; media: string; tag: string; seccion: string };

  beforeEach(async () => {
    await vaciar(prisma);
    const slot = await prisma.adSlot.create({ data: { clave: "portada-superior", nombre: "P", ubicacion: "u", tamanos: "t" } });
    const media = await prisma.media.create({
      data: { archivo: "a", alt: "x", credito: "y", ancho: 970, alto: 250, origen: "PROPIA", variantes: { webp: [{ ancho: 970, ruta: "/media/a/970.webp" }], avif: [] } },
    });
    const tag = await prisma.tag.create({ data: { nombre: "Nacajuca", slug: "nacajuca", tipo: "MUNICIPIO" } });
    const seccion = await prisma.section.create({ data: { nombre: "Elecciones 2027", slug: "elecciones-2027" } });
    ids = { slot: slot.id, media: media.id, tag: tag.id, seccion: seccion.id };
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("solo anuncios activos, completos y no vencidos; el espacio vacío no regresa nada", async () => {
    const ahora = new Date("2026-12-10T12:00:00Z");
    expect(anunciosPara(await cargarAnuncios(prisma, ahora), "portada-superior", {}, ahora)).toEqual([]);
    await prisma.adCreative.createMany({
      data: [
        { slotId: ids.slot, tipo: "IMAGEN", mediaId: ids.media, urlDestino: "https://anunciante.mx", alt: "Anuncio", pagadoPor: "Partido X" },
        { slotId: ids.slot, tipo: "IMAGEN", mediaId: ids.media, urlDestino: "https://viejo.mx", alt: "Viejo", fin: new Date("2026-12-01T00:00:00Z") },
        { slotId: ids.slot, tipo: "IMAGEN", mediaId: null, urlDestino: "https://sin-imagen.mx", alt: "Roto" },
        { slotId: ids.slot, tipo: "IMAGEN", mediaId: ids.media, urlDestino: "https://pausado.mx", alt: "P", activo: false },
      ],
    });
    const lista = await cargarAnuncios(prisma, ahora);
    expect(lista.map((a) => a.urlDestino)).toEqual(["https://anunciante.mx"]);
    expect(lista[0]).toMatchObject({ pagadoPor: "Partido X", imagen: { src: "/media/a/970.webp", ancho: 970, alto: 250 } });
    await prisma.adSlot.update({ where: { id: ids.slot }, data: { activo: false } });
    expect(await cargarAnuncios(prisma, ahora)).toEqual([]);
  });

  it("avisos Vertex por municipio y por sección", async () => {
    await prisma.vertexCta.create({
      data: { coincidencia: "MUNICIPIO", tagId: ids.tag, texto: "Resultados de Nacajuca", url: "https://vertexapp.org/nacajuca" },
    });
    await prisma.vertexCta.create({
      data: { coincidencia: "SECCION", sectionId: ids.seccion, texto: "Compara con el histórico", url: "https://vertexapp.org/2027" },
    });
    const avisos = await cargarAvisos(prisma);
    expect(elegirAviso(avisos, { tipo: "INFORMACION", etiquetas: [], municipio: "nacajuca", seccion: "elecciones-2027" })?.texto).toBe(
      "Resultados de Nacajuca",
    );
    expect(elegirAviso(avisos, { tipo: "INFORMACION", etiquetas: [], municipio: null, seccion: "elecciones-2027" })?.texto).toBe(
      "Compara con el histórico",
    );
  });
});
