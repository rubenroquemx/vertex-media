import sharp from "sharp";

/**
 * Recortes por punto focal (SPEC 12.6): 16:9, 4:3, 1:1, 9:16 (historias) y 1200×630 (redes, 14.3).
 * El recorte es la caja más grande de esa proporción que cabe en la foto, centrada en el punto focal sin
 * salirse de la imagen. Sin reconocimiento facial: el punto lo marca el editor.
 */

export const RECORTES = {
  "16x9": { proporcion: 16 / 9, anchos: [480, 800, 1200, 1600] },
  "4x3": { proporcion: 4 / 3, anchos: [480, 800, 1200] },
  "1x1": { proporcion: 1, anchos: [400, 800, 1200] },
  "9x16": { proporcion: 9 / 16, anchos: [540, 1080] },
  og: { proporcion: 1200 / 630, anchos: [1200] },
} as const;

export type ClaveRecorte = keyof typeof RECORTES;
export const CLAVES_RECORTE = Object.keys(RECORTES) as ClaveRecorte[];

export interface PuntoFocal {
  x: number;
  y: number;
}

export function puntoFocalValido(v: unknown): PuntoFocal {
  const p = v as Partial<PuntoFocal> | null;
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0.5);
  return { x: n(p?.x), y: n(p?.y) };
}

/** Caja de recorte (en píxeles) para una proporción y un punto focal. Función pura. */
export function cajaRecorte(ancho: number, alto: number, proporcion: number, foco: PuntoFocal) {
  let w = ancho;
  let h = Math.round(ancho / proporcion);
  if (h > alto) {
    h = alto;
    w = Math.round(alto * proporcion);
  }
  const centroX = foco.x * ancho;
  const centroY = foco.y * alto;
  const left = Math.round(Math.min(Math.max(centroX - w / 2, 0), ancho - w));
  const top = Math.round(Math.min(Math.max(centroY - h / 2, 0), alto - h));
  return { left, top, width: w, height: h };
}

export interface ArchivoRecorte {
  clave: ClaveRecorte;
  ancho: number;
  alto: number;
  formato: "webp" | "avif";
  datos: Buffer;
}

/** Nombre de archivo de un recorte: "16x9-800.webp". */
export const nombreRecorte = (clave: ClaveRecorte, ancho: number, formato: "webp" | "avif") => `${clave}-${ancho}.${formato}`;

export async function generarRecortes(fuente: Buffer, foco: PuntoFocal): Promise<ArchivoRecorte[]> {
  const meta = await sharp(fuente).metadata();
  const ancho = meta.width ?? 0;
  const alto = meta.height ?? 0;
  if (!ancho || !alto) return [];
  const archivos: ArchivoRecorte[] = [];
  for (const clave of CLAVES_RECORTE) {
    const { proporcion, anchos } = RECORTES[clave];
    const caja = cajaRecorte(ancho, alto, proporcion, foco);
    const recortada = sharp(fuente).extract(caja);
    // Nunca se agranda: si la caja es más chica que el ancho pedido, se usa su tamaño.
    const tamanos = [...new Set(anchos.map((a) => Math.min(a, caja.width)))];
    for (const a of tamanos) {
      const h = Math.round(a / proporcion);
      const r = recortada.clone().resize({ width: a, height: h, fit: "cover" });
      archivos.push({ clave, ancho: a, alto: h, formato: "webp", datos: await r.clone().webp({ quality: 80 }).toBuffer() });
      // Las historias y la imagen para redes solo en WebP: WhatsApp y Facebook no leen AVIF.
      if (clave !== "og" && clave !== "9x16") {
        archivos.push({ clave, ancho: a, alto: h, formato: "avif", datos: await r.clone().avif({ quality: 55, effort: 4 }).toBuffer() });
      }
    }
  }
  return archivos;
}
