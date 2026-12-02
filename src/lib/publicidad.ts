/**
 * Reglas de publicidad (SPEC 10.6) y de los avisos "Datos en Vertex" (10.7). Funciones puras.
 */

export const ESPACIOS = ["portada-superior", "portada-medio", "nota-cuerpo-1", "nota-cuerpo-2", "nota-lateral", "nota-final", "seccion-lista"] as const;
export type Espacio = (typeof ESPACIOS)[number];

export interface AnuncioVigente {
  id: string;
  espacio: string;
  tipo: "IMAGEN" | "ADSENSE" | "VERTEX";
  version: "TODAS" | "ESCRITORIO" | "MOVIL";
  cobertura: "NACIONAL" | "TABASCO" | null;
  seccionesExcluidas: string[];
  inicio: string | null;
  fin: string | null;
  creado: string;
}

/**
 * Anuncios para un espacio y una página: dentro de sus fechas, de la cobertura de la página (o de ambas) y sin la
 * sección excluida. Uno por versión (escritorio y móvil), el más reciente primero. Vacío = no se dibuja nada.
 */
export function anunciosPara<T extends AnuncioVigente>(
  anuncios: T[],
  espacio: Espacio,
  contexto: { cobertura?: "NACIONAL" | "TABASCO" | null; seccion?: string | null },
  ahora = new Date(),
): T[] {
  const t = ahora.getTime();
  const validos = anuncios
    .filter((a) => a.espacio === espacio)
    .filter((a) => (!a.inicio || new Date(a.inicio).getTime() <= t) && (!a.fin || new Date(a.fin).getTime() > t))
    .filter((a) => !a.cobertura || !contexto.cobertura || a.cobertura === contexto.cobertura)
    .filter((a) => !contexto.seccion || !a.seccionesExcluidas.includes(contexto.seccion))
    .sort((a, b) => b.creado.localeCompare(a.creado));
  const todas = validos.find((a) => a.version === "TODAS");
  if (todas) return [todas];
  return (["ESCRITORIO", "MOVIL"] as const).flatMap((v) => validos.find((a) => a.version === v) ?? []);
}

/** Anuncios dentro del texto (10.6): el primero tras el 3.er párrafo; el segundo tras el 7.º solo con 9 o más y si no es Breve. */
export function espaciosEnTexto(parrafos: number, esBreve: boolean): Array<{ espacio: Espacio; despuesDe: number }> {
  const r: Array<{ espacio: Espacio; despuesDe: number }> = [];
  if (parrafos >= 3) r.push({ espacio: "nota-cuerpo-1", despuesDe: 3 });
  if (parrafos >= 9 && !esBreve) r.push({ espacio: "nota-cuerpo-2", despuesDe: 7 });
  return r;
}

/**
 * Código de AdSense pegado en el panel (10.6): solo se acepta si es de Google, y de él solo se guarda el número de
 * bloque (data-ad-slot). El cliente (ca-pub-…) debe ser el de ADSENSE_CLIENTE. Cualquier otro script se rechaza.
 */
export function leerCodigoAdsense(codigo: string, clienteEsperado: string | undefined): { slot: string } | { error: string } {
  const c = codigo.trim();
  if (!c) return { error: "Pega el código de la unidad de AdSense." };
  const scripts = [...c.matchAll(/<script\b[^>]*>/gi)].map((m) => m[0]);
  for (const s of scripts) {
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(s)?.[1];
    if (src && !/^https:\/\/pagead2\.googlesyndication\.com\//.test(src)) return { error: "El código trae un script que no es de Google." };
  }
  if (/on\w+\s*=/i.test(c) || /javascript:/i.test(c)) return { error: "El código no parece una unidad de AdSense." };
  const cliente = /data-ad-client\s*=\s*["'](ca-pub-\d{10,20})["']/i.exec(c)?.[1];
  const slot = /data-ad-slot\s*=\s*["'](\d{6,20})["']/i.exec(c)?.[1];
  if (!cliente || !slot) return { error: "No encontramos data-ad-client y data-ad-slot en el código." };
  if (!clienteEsperado) return { error: "Falta configurar ADSENSE_CLIENTE en el servidor." };
  if (cliente !== clienteEsperado) return { error: `El código es de otra cuenta (${cliente}).` };
  return { slot };
}

// ───── Avisos "Datos en Vertex" (10.7) ─────

export interface AvisoVertex {
  id: string;
  coincidencia: "ETIQUETA" | "MUNICIPIO" | "SECCION";
  valor: string;
  texto: string;
  textoBoton: string;
  url: string;
  prioridad: number;
}

/** Solo enlaces normales hacia la app de Vertex (vertexapp.org), nunca hacia este portal ni otros sitios. */
export function urlVertexValida(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "vertexapp.org" || (u.hostname.endsWith(".vertexapp.org") && !u.hostname.startsWith("media.")));
  } catch {
    return false;
  }
}

/** Máximo un aviso por nota; nunca en Opinión. Gana el de mayor prioridad; a igual prioridad, etiqueta > municipio > sección. */
export function elegirAviso(
  avisos: AvisoVertex[],
  nota: { tipo: string | null; etiquetas: string[]; municipio: string | null; seccion: string | null },
): AvisoVertex | null {
  if (nota.tipo === "OPINION") return null;
  const peso = { ETIQUETA: 3, MUNICIPIO: 2, SECCION: 1 } as const;
  const aplican = avisos.filter(
    (a) =>
      (a.coincidencia === "ETIQUETA" && nota.etiquetas.includes(a.valor)) ||
      (a.coincidencia === "MUNICIPIO" && nota.municipio === a.valor) ||
      (a.coincidencia === "SECCION" && nota.seccion === a.valor),
  );
  return aplican.sort((a, b) => b.prioridad - a.prioridad || peso[b.coincidencia] - peso[a.coincidencia])[0] ?? null;
}

/** Parámetros UTM para medir qué notas mandan visitas a la app (10.7). */
export function conUtm(url: string, datos: { medio: string; campana: string | null; contenido: string }): string {
  const u = new URL(url);
  u.searchParams.set("utm_source", "noticias");
  u.searchParams.set("utm_medium", datos.medio);
  if (datos.campana) u.searchParams.set("utm_campaign", datos.campana);
  u.searchParams.set("utm_content", datos.contenido);
  return u.toString();
}
