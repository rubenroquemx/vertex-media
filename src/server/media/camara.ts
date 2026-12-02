import exifr from "exifr";

/**
 * Datos de la cámara (SPEC 12.6): antes de limpiar los metadatos se leen autor, fecha y descripción (IPTC y
 * EXIF básico). La ubicación (GPS, ciudad, país) no se lee ni se guarda.
 */

export interface DatosCamara {
  autor: string | null;
  fecha: Date | null;
  descripcion: string | null;
}

const texto = (v: unknown, max: number): string | null => {
  const t = Array.isArray(v) ? v.join(", ") : typeof v === "string" ? v : null;
  const limpio = t?.replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim();
  return limpio ? limpio.slice(0, max) : null;
};

export async function leerDatosCamara(archivo: Buffer): Promise<DatosCamara> {
  try {
    const d = (await exifr.parse(archivo, {
      tiff: true,
      exif: true,
      iptc: true,
      xmp: false,
      icc: false,
      jfif: false,
      ihdr: false,
      gps: false,
      interop: false,
      makerNote: false,
      userComment: false,
      pick: ["Artist", "ImageDescription", "DateTimeOriginal", "CreateDate", "Byline", "Caption", "DateCreated", "Headline"],
    })) as Record<string, unknown> | undefined;
    if (!d) return { autor: null, fecha: null, descripcion: null };
    const fechaBruta = d.DateTimeOriginal ?? d.CreateDate ?? d.DateCreated;
    const fecha = fechaBruta instanceof Date && !Number.isNaN(fechaBruta.getTime()) ? fechaBruta : null;
    return {
      autor: texto(d.Byline ?? d.Artist, 160),
      fecha,
      descripcion: texto(d.Caption ?? d.ImageDescription ?? d.Headline, 600),
    };
  } catch {
    // Metadatos dañados o ausentes: la foto se sube igual.
    return { autor: null, fecha: null, descripcion: null };
  }
}
