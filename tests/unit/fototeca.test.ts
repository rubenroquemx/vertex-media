import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { cajaRecorte, generarRecortes, puntoFocalValido } from "@/server/media/recortes";
import { leerDatosCamara } from "@/server/media/camara";
import { licenciaLibre, creditoCommons } from "@/server/media/commons";
import { renglones, svgTarjeta } from "@/server/media/tarjeta";
import { imagenPublica } from "@/lib/imagenes";

describe("recortes por punto focal (12.6)", () => {
  it("la caja es la más grande de esa proporción y sigue al punto focal sin salirse", () => {
    // Foto 1600×900, recorte 1:1 → 900×900
    expect(cajaRecorte(1600, 900, 1, { x: 0.5, y: 0.5 })).toEqual({ left: 350, top: 0, width: 900, height: 900 });
    // Punto focal a la izquierda: la caja se pega al borde, no sale de la foto
    expect(cajaRecorte(1600, 900, 1, { x: 0, y: 0.5 }).left).toBe(0);
    expect(cajaRecorte(1600, 900, 1, { x: 1, y: 0.5 }).left).toBe(700);
    // 9:16 en una foto horizontal: alto completo
    expect(cajaRecorte(1600, 900, 9 / 16, { x: 0.8, y: 0.5 })).toEqual({ left: 1027, top: 0, width: 506, height: 900 });
  });

  it("el punto focal siempre queda entre 0 y 1", () => {
    expect(puntoFocalValido({ x: 2, y: -1 })).toEqual({ x: 1, y: 0 });
    expect(puntoFocalValido("basura")).toEqual({ x: 0.5, y: 0.5 });
  });

  it("genera las cinco proporciones sin agrandar y la de redes de 1200×630 en WebP", async () => {
    const foto = await sharp({ create: { width: 2000, height: 1200, channels: 3, background: "#1f5662" } }).webp().toBuffer();
    const r = await generarRecortes(foto, { x: 0.5, y: 0.5 });
    const og = r.filter((x) => x.clave === "og");
    expect(og.map((x) => [x.ancho, x.alto, x.formato])).toEqual([[1200, 630, "webp"]]);
    expect(new Set(r.map((x) => x.clave))).toEqual(new Set(["16x9", "4x3", "1x1", "9x16", "og"]));
    const historia = r.find((x) => x.clave === "9x16" && x.ancho === 540)!;
    expect((await sharp(historia.datos).metadata()).height).toBe(960);
    // La caja 9:16 mide 675 px de ancho: no se pide la de 1080.
    expect(r.some((x) => x.clave === "9x16" && x.ancho === 1080)).toBe(false);
  });

  it("imagenPublica usa el recorte si existe y la foto completa si no", () => {
    const m = {
      variantes: { webp: [{ ancho: 800, ruta: "/media/a/800.webp" }], avif: [] },
      recortes: { og: { webp: [{ ancho: 1200, ruta: "/media/a/og-1200.webp" }], avif: [] } },
      ancho: 1600,
      alto: 900,
      alt: "x",
      credito: "y",
      pieDeFoto: null,
    };
    expect(imagenPublica(m, 1200, "og")).toMatchObject({ src: "/media/a/og-1200.webp", ancho: 1200, alto: 630 });
    expect(imagenPublica(m, 1200, "1x1")).toMatchObject({ src: "/media/a/800.webp", ancho: 1600, alto: 900 });
  });
});

describe("datos de la cámara (12.6)", () => {
  it("lee autor, descripción y fecha; nunca la ubicación", async () => {
    const foto = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#ccc" } })
      .withExif({ IFD0: { Artist: "Ana Perez", ImageDescription: "Pleno del Congreso" } })
      .jpeg()
      .toBuffer();
    const d = await leerDatosCamara(foto);
    // EXIF es ASCII: sin acentos (IPTC sí los admite).
    expect(d.autor).toBe("Ana Perez");
    expect(d.descripcion).toBe("Pleno del Congreso");
    expect(Object.keys(d).sort()).toEqual(["autor", "descripcion", "fecha"]);
  });

  it("sin metadatos o dañados, regresa vacío sin fallar", async () => {
    expect(await leerDatosCamara(Buffer.from("no es una imagen"))).toEqual({ autor: null, fecha: null, descripcion: null });
  });
});

describe("Wikimedia Commons (12.6)", () => {
  it("solo licencias libres", () => {
    for (const l of ["CC BY-SA 4.0", "CC BY 2.0", "CC0", "Public domain", "PD-USGov"]) expect(licenciaLibre(l)).toBe(true);
    for (const l of ["Fair use", "All rights reserved", "", null, "CC BY-NC 4.0"]) expect(licenciaLibre(l)).toBe(false);
  });

  it("crédito con autor, licencia y origen", () => {
    expect(creditoCommons({ autor: "Juan", licencia: "CC BY-SA 4.0" })).toBe("Foto: Juan · CC BY-SA 4.0 · Wikimedia Commons");
  });
});

describe("tarjeta tipográfica (12.6)", () => {
  it("parte el titular en renglones sin cortar palabras y con puntos suspensivos si no cabe", () => {
    expect(renglones("El Congreso de Tabasco aprueba la reforma electoral", 20, 5)).toEqual([
      "El Congreso de",
      "Tabasco aprueba la",
      "reforma electoral",
    ]);
    expect(renglones("uno dos tres cuatro cinco seis", 4, 2)).toEqual(["uno", "dos…"]);
  });

  it("escapa el texto: un titular no puede meter etiquetas en el SVG", () => {
    const svg = svgTarjeta({ titular: 'Dijo "no" <script>alert(1)</script> & más', cobertura: "TABASCO", medio: "Vertex" });
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).toContain("◆ TABASCO");
  });
});
