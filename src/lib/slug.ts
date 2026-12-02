/**
 * Slugs (SPEC 12.2): minúsculas, sin acentos ni palabras vacías, máximo 6 palabras.
 */

const PALABRAS_VACIAS = new Set([
  "a", "al", "ante", "bajo", "con", "contra", "de", "del", "desde", "durante", "e", "el", "en", "entre",
  "es", "esta", "este", "esto", "hacia", "hasta", "la", "las", "lo", "los", "mas", "mediante", "ni", "o",
  "para", "pero", "por", "que", "se", "segun", "sin", "sobre", "su", "sus", "tras", "u", "un", "una",
  "unas", "unos", "y", "ya",
]);

export function quitarAcentos(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function palabras(texto: string): string[] {
  return quitarAcentos(texto)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
}

/** Slug de nota: sin palabras vacías y hasta 6 palabras. */
export function slugNota(titular: string, maxPalabras = 6): string {
  const todas = palabras(titular);
  const utiles = todas.filter((p) => !PALABRAS_VACIAS.has(p));
  const elegidas = (utiles.length > 0 ? utiles : todas).slice(0, maxPalabras);
  return elegidas.join("-") || "nota";
}

/** Slug simple (nombres de personas, etiquetas, secciones): conserva todas las palabras. */
export function slugSimple(texto: string): string {
  return palabras(texto).join("-");
}

/** Agrega -2, -3… hasta encontrar uno libre. */
export async function slugDisponible(
  base: string,
  existe: (slug: string) => Promise<boolean>,
): Promise<string> {
  if (!(await existe(base))) return base;
  for (let n = 2; n < 1000; n++) {
    const candidato = `${base}-${n}`;
    if (!(await existe(candidato))) return candidato;
  }
  throw new Error("No se encontró un slug disponible");
}

/** Slugs que no pueden ser sección porque chocan con otras rutas (DECISIONES D5). */
export const SLUGS_RESERVADOS = new Set([
  "nacional", "tabasco", "buscar", "tema", "autor", "admin", "api", "correcciones", "historias",
  "pregunta", "promesas", "replica", "politica-editorial", "como-verificamos", "como-medimos",
  "aviso-de-privacidad", "quienes-somos", "equipo", "contacto", "terminos-y-condiciones", "cookies",
  "publicidad", "boletin", "sitemap", "sitemaps", "rss", "feed", "robots", "indexnow", "_next",
]);
