import { quitarAcentos } from "./slug";

/**
 * Corrección ortográfica básica de la búsqueda (SPEC 10: "¿Quisiste decir…?"): compara cada palabra con un
 * vocabulario del propio portal (titulares y etiquetas) por similitud de trigramas. Funciones puras.
 */

export function normalizar(t: string): string {
  return quitarAcentos(t).toLowerCase().replace(/[^a-z0-9ñ\s]/g, " ").replace(/\s+/g, " ").trim();
}

function trigramas(palabra: string): Set<string> {
  const p = `  ${palabra} `;
  const r = new Set<string>();
  for (let i = 0; i < p.length - 2; i++) r.add(p.slice(i, i + 3));
  return r;
}

/** Similitud de trigramas, como pg_trgm: |A∩B| / |A∪B|. */
export function similitud(a: string, b: string): number {
  const ta = trigramas(a);
  const tb = trigramas(b);
  let comun = 0;
  for (const t of ta) if (tb.has(t)) comun++;
  return comun / (ta.size + tb.size - comun || 1);
}

/** Palabras de 4 letras o más, sin repetir, para el vocabulario. */
export function vocabularioDe(textos: string[]): string[] {
  const v = new Set<string>();
  for (const t of textos) for (const w of normalizar(t).split(" ")) if (w.length >= 4) v.add(w);
  return [...v];
}

/**
 * Propone la búsqueda corregida o null si todas las palabras existen o no hay nada parecido.
 * Una palabra se cambia si no está en el vocabulario y hay otra con similitud ≥ 0.45.
 */
export function quisisteDecir(consulta: string, vocabulario: string[], umbral = 0.45): string | null {
  const conocidas = new Set(vocabulario);
  let cambio = false;
  const palabras = normalizar(consulta)
    .split(" ")
    .filter(Boolean)
    .map((w) => {
      if (w.length < 4 || conocidas.has(w)) return w;
      let mejor = { w, s: 0 };
      for (const c of vocabulario) {
        const s = similitud(w, c);
        if (s > mejor.s) mejor = { w: c, s };
      }
      if (mejor.s >= umbral && mejor.w !== w) {
        cambio = true;
        return mejor.w;
      }
      return w;
    });
  return cambio ? palabras.join(" ") : null;
}
