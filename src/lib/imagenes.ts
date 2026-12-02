/** Variantes de una imagen subida (WebP y AVIF por ancho) para `srcset` (SPEC 12.4). Funciones puras. */

export interface ImagenPublica {
  src: string;
  webp: string;
  avif: string;
  ancho: number;
  alto: number;
  alt: string;
  credito: string;
  pie: string | null;
}

type Lista = Array<{ ancho: number; ruta: string }>;

function lista(variantes: unknown, formato: "webp" | "avif"): Lista {
  const v = variantes as { webp?: Lista; avif?: Lista } | null;
  const l = v?.[formato];
  return Array.isArray(l) ? l.filter((x) => typeof x?.ruta === "string" && x.ruta.startsWith("/media/")) : [];
}

export function srcset(variantes: unknown, formato: "webp" | "avif"): string {
  return lista(variantes, formato)
    .map((x) => `${x.ruta} ${x.ancho}w`)
    .join(", ");
}

/** La variante más cercana al ancho pedido (o la mayor que haya). */
export function variante(variantes: unknown, anchoDeseado = 1200): string | null {
  const l = lista(variantes, "webp");
  if (!l.length) return null;
  return (l.find((x) => x.ancho >= anchoDeseado) ?? l.at(-1))!.ruta;
}

/** Proporciones de los recortes por punto focal (src/server/media/recortes.ts). */
const PROPORCION: Record<string, number> = { "16x9": 16 / 9, "4x3": 4 / 3, "1x1": 1, "9x16": 9 / 16, og: 1200 / 630 };

export type Recorte = "16x9" | "4x3" | "1x1" | "9x16" | "og";

/**
 * Imagen lista para el portal. Con `recorte`, usa el recorte por punto focal de esa proporción si existe
 * (las fotos anteriores a la fototeca no lo tienen y usan la foto completa).
 */
export function imagenPublica(
  m: {
    variantes: unknown;
    recortes?: unknown;
    ancho: number;
    alto: number;
    alt: string;
    credito: string;
    pieDeFoto: string | null;
  } | null,
  anchoBase = 1200,
  recorte?: Recorte,
): ImagenPublica | null {
  if (!m) return null;
  const grupo = recorte ? (m.recortes as Record<string, unknown> | null | undefined)?.[recorte] : undefined;
  const fuente = grupo && lista(grupo, "webp").length ? grupo : m.variantes;
  const src = variante(fuente, anchoBase);
  if (!src) return null;
  const mayor = lista(fuente, "webp").at(-1)?.ancho ?? m.ancho;
  const usaRecorte = fuente === grupo;
  return {
    src,
    webp: srcset(fuente, "webp"),
    avif: srcset(fuente, "avif"),
    ancho: usaRecorte ? mayor : m.ancho,
    alto: usaRecorte ? Math.round(mayor / PROPORCION[recorte!]!) : m.alto,
    alt: m.alt,
    credito: m.credito,
    pie: m.pieDeFoto,
  };
}
