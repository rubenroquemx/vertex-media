import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { formatoPorContenido, ImagenRechazada, procesarImagen, TAMANO_MAXIMO } from "@/server/media/procesar";

async function jpegConGps(ancho: number, alto: number) {
  return sharp({ create: { width: ancho, height: alto, channels: 3, background: "#1f5662" } })
    .jpeg()
    .withExif({ IFD0: { Artist: "Fotógrafo" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "17/1 59/1 0/1" } })
    .toBuffer();
}

describe("imágenes subidas", () => {
  it("reconoce el formato por el contenido, no por la extensión", async () => {
    expect(formatoPorContenido(await jpegConGps(10, 10))).toBe("jpeg");
    expect(formatoPorContenido(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(formatoPorContenido(Buffer.from("GIF89a............"))).toBeNull();
  });

  it("rechaza SVG, archivos falsos y los que pesan más de 10 MB", async () => {
    await expect(procesarImagen(Buffer.from("<svg onload=alert(1)></svg>          "))).rejects.toBeInstanceOf(ImagenRechazada);
    // Un "PNG" que solo tiene la cabecera
    const falso = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100)]);
    await expect(procesarImagen(falso)).rejects.toBeInstanceOf(ImagenRechazada);
    await expect(procesarImagen(Buffer.alloc(TAMANO_MAXIMO + 1))).rejects.toThrow(/10 MB/);
  });

  it("genera variantes WebP y AVIF sin agrandar y sin metadatos EXIF ni GPS", async () => {
    const r = await procesarImagen(await jpegConGps(1300, 731));
    expect(r.ancho).toBe(1300);
    expect(r.variantes.map((v) => `${v.ancho}.${v.formato}`)).toEqual([
      "480.webp", "480.avif", "800.webp", "800.avif", "1200.webp", "1200.avif", "1300.webp", "1300.avif",
    ]);
    for (const v of r.variantes) {
      const meta = await sharp(v.datos).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.width).toBe(v.ancho);
    }
  });
});
