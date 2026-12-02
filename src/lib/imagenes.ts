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

export function imagenPublica(
  m: { variantes: unknown; ancho: number; alto: number; alt: string; credito: string; pieDeFoto: string | null } | null,
  anchoBase = 1200,
): ImagenPublica | null {
  if (!m) return null;
  const src = variante(m.variantes, anchoBase);
  if (!src) return null;
  return {
    src,
    webp: srcset(m.variantes, "webp"),
    avif: srcset(m.variantes, "avif"),
    ancho: m.ancho,
    alto: m.alto,
    alt: m.alt,
    credito: m.credito,
    pie: m.pieDeFoto,
  };
}
