import sharp, { type Metadata } from "sharp";

/**
 * Imágenes subidas (13.1): solo JPG, PNG, WebP y AVIF reconocidos por su contenido real (no por la
 * extensión), máximo 10 MB, SVG prohibido. Todo se vuelve a codificar con sharp, lo que borra EXIF y
 * la ubicación GPS. Se generan variantes WebP y AVIF en varios anchos (12.4).
 */

export const TAMANO_MAXIMO = 10 * 1024 * 1024;
export const ANCHOS = [480, 800, 1200, 1600, 2400] as const;
const PIXELES_MAXIMOS = 60_000_000;

export class ImagenRechazada extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ImagenRechazada";
  }
}

type Formato = "jpeg" | "png" | "webp" | "avif";

/** Reconoce el formato por sus primeros bytes ("números mágicos"). */
export function formatoPorContenido(b: Buffer): Formato | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (b.toString("ascii", 4, 8) === "ftyp") {
    const marca = b.toString("ascii", 8, 12);
    if (marca === "avif" || marca === "avis") return "avif";
  }
  return null;
}

export interface Variante {
  ancho: number;
  alto: number;
  formato: "webp" | "avif";
  datos: Buffer;
}

export interface ImagenProcesada {
  ancho: number;
  alto: number;
  variantes: Variante[];
  /** Copia ya girada y sin metadatos (WebP de alta calidad, máximo 2400 px) para generar los recortes. */
  fuente: Buffer;
}

export async function procesarImagen(entrada: Buffer): Promise<ImagenProcesada> {
  if (entrada.length > TAMANO_MAXIMO) throw new ImagenRechazada("La imagen pesa más de 10 MB.");
  const formato = formatoPorContenido(entrada);
  if (!formato) throw new ImagenRechazada("Solo se aceptan imágenes JPG, PNG, WebP o AVIF.");

  let meta: Metadata;
  try {
    meta = await sharp(entrada, { limitInputPixels: PIXELES_MAXIMOS }).metadata();
  } catch {
    throw new ImagenRechazada("El archivo está dañado o no es una imagen válida.");
  }
  const esperado = formato === "avif" ? "heif" : formato;
  if (meta.format !== esperado || !meta.width || !meta.height) {
    throw new ImagenRechazada("El contenido del archivo no coincide con una imagen válida.");
  }

  // rotate() aplica la orientación de la cámara antes de borrar los metadatos.
  const base = sharp(entrada, { limitInputPixels: PIXELES_MAXIMOS }).rotate();
  const { width: anchoReal = meta.width, height: altoReal = meta.height } = await base
    .clone()
    .toBuffer({ resolveWithObject: true })
    .then((r) => r.info);

  const anchos = [...new Set([...ANCHOS.filter((a) => a < anchoReal), Math.min(anchoReal, ANCHOS.at(-1)!)])];
  const variantes: Variante[] = [];
  for (const ancho of anchos) {
    const redim = base.clone().resize({ width: ancho, withoutEnlargement: true });
    const webp = await redim.clone().webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    variantes.push({ ancho, alto: webp.info.height, formato: "webp", datos: webp.data });
    const avif = await redim.clone().avif({ quality: 55, effort: 4 }).toBuffer({ resolveWithObject: true });
    variantes.push({ ancho, alto: avif.info.height, formato: "avif", datos: avif.data });
  }
  const fuente = await base.clone().resize({ width: ANCHOS.at(-1)!, withoutEnlargement: true }).webp({ quality: 90 }).toBuffer();
  return { ancho: anchoReal, alto: altoReal, variantes, fuente };
}
