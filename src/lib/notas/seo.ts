import { textoPlano, type NodoTipTap } from "./documento";

/**
 * Semáforo SEO de cada nota (SPEC 12.2; PLAN-FASE-3 1.3). Función pura: la usan el editor (en vivo) y el
 * servidor (al publicar o programar). Las reglas en rojo bloquean Publicar; las amarillas solo avisan.
 * La propuesta automática con IA (ai:seo) llega en la Fase 5.
 */

export const SEO_TITULO_MAX = 65;
export const SEO_CLAVE_EN = 60;
export const SEO_DESC_MIN = 140;
export const SEO_DESC_MAX = 160;
export const SEO_ENLACES_MIN = 2;
export const SEO_SECUNDARIAS_MAX = 5;
export const SOCIAL_TITULO_MAX = 95;
export const SOCIAL_DESC_MAX = 200;

export type NivelSeo = "verde" | "amarillo" | "rojo";

export interface ReglaSeo {
  clave: string;
  texto: string;
  nivel: NivelSeo;
  detalle?: string;
}

export interface DatosSeo {
  titular: string;
  bajada: string | null;
  seoTitulo: string | null;
  seoDescripcion: string | null;
  palabraClave: string | null;
  palabrasSecundarias: string[];
  cuerpo: NodoTipTap;
  imagenAlt: string | null;
  /** Otra nota publicada en los últimos 30 días con la misma palabra clave (12.1 paso 4). */
  canibalizacion: { titular: string; ruta: string | null } | null;
  /** Origen del portal (SITE_URL) para reconocer enlaces internos absolutos. */
  sitio?: string;
}

/** Minúsculas y sin acentos, para comparar palabras clave con el texto. */
export function normalizarSeo(t: string): string {
  return t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const contiene = (texto: string, clave: string) => Boolean(clave) && normalizarSeo(texto).includes(normalizarSeo(clave));

/** Lo que va en `<title>` antes de " | Vertex": el título SEO o, si está vacío, el titular. */
export function tituloSeoEfectivo(d: Pick<DatosSeo, "seoTitulo" | "titular">): string {
  return (d.seoTitulo?.trim() || d.titular.trim()).replace(/\s+/g, " ");
}

/** Meta descripción: la escrita o, si está vacía, la bajada. */
export function descripcionEfectiva(d: Pick<DatosSeo, "seoDescripcion" | "bajada">): string {
  return (d.seoDescripcion?.trim() || d.bajada?.trim() || "").replace(/\s+/g, " ");
}

function primerParrafo(doc: NodoTipTap): string {
  const p = (doc.content ?? []).find((n) => n.type === "paragraph" && textoPlano({ type: "doc", content: [n] }).trim());
  return p ? textoPlano({ type: "doc", content: [p] }) : "";
}

function subtitulosH2(doc: NodoTipTap): string[] {
  return (doc.content ?? [])
    .filter((n) => n.type === "heading" && Number(n.attrs?.level ?? 2) === 2)
    .map((n) => textoPlano({ type: "doc", content: [n] }));
}

/** Enlaces internos del cuerpo: enlaces de texto y cajas de contexto que apuntan al propio portal. */
export function enlacesInternos(doc: NodoTipTap, sitio?: string): number {
  const origen = sitio ? sitio.replace(/\/$/, "") : null;
  const interno = (href: unknown) =>
    typeof href === "string" && ((href.startsWith("/") && !href.startsWith("//")) || (origen !== null && href.startsWith(`${origen}/`)));
  let total = 0;
  const recorrer = (n: NodoTipTap) => {
    for (const m of n.marks ?? []) if (m.type === "link" && interno(m.attrs?.href)) total++;
    if (n.type === "cajaContexto" && interno(n.attrs?.url)) total++;
    n.content?.forEach(recorrer);
  };
  recorrer(doc);
  return total;
}

export function revisarSeo(d: DatosSeo): ReglaSeo[] {
  const clave = d.palabraClave?.trim() ?? "";
  const secundarias = d.palabrasSecundarias.map((s) => s.trim()).filter(Boolean);
  const titulo = tituloSeoEfectivo(d);
  const desc = descripcionEfectiva(d);
  const reglas: ReglaSeo[] = [];

  reglas.push({
    clave: "palabra_clave",
    texto: "Palabra clave principal",
    nivel: clave ? "verde" : "rojo",
    detalle: clave ? undefined : "La frase de 2 a 5 palabras que alguien escribiría en Google para encontrar este hecho.",
  });

  const posClave = clave ? normalizarSeo(titulo).indexOf(normalizarSeo(clave)) : -1;
  reglas.push({
    clave: "titulo",
    texto: `Título SEO de máximo ${SEO_TITULO_MAX} caracteres, con la palabra clave al inicio`,
    nivel:
      titulo.length > SEO_TITULO_MAX
        ? "rojo"
        : !clave || posClave === -1 || posClave + clave.length > SEO_CLAVE_EN
          ? "amarillo"
          : "verde",
    detalle:
      titulo.length > SEO_TITULO_MAX
        ? `${titulo.length} de ${SEO_TITULO_MAX}`
        : clave && posClave === -1
          ? "La palabra clave no aparece en el título"
          : `${titulo.length} de ${SEO_TITULO_MAX}`,
  });

  reglas.push({
    clave: "descripcion",
    texto: `Meta descripción de ${SEO_DESC_MIN} a ${SEO_DESC_MAX} caracteres, con la palabra clave`,
    nivel: !desc ? "rojo" : desc.length < SEO_DESC_MIN || desc.length > SEO_DESC_MAX || !contiene(desc, clave) ? "amarillo" : "verde",
    detalle: !desc
      ? "Escríbela o llena la bajada"
      : clave && !contiene(desc, clave)
        ? `${desc.length} caracteres · sin la palabra clave`
        : `${desc.length} caracteres${d.seoDescripcion?.trim() ? "" : " (se usa la bajada)"}`,
  });

  reglas.push({
    clave: "primer_parrafo",
    texto: "La palabra clave aparece en el primer párrafo",
    nivel: clave && contiene(primerParrafo(d.cuerpo), clave) ? "verde" : "amarillo",
  });

  const h2 = subtitulosH2(d.cuerpo);
  reglas.push({
    clave: "subtitulos",
    texto: "Al menos un subtítulo H2 con una palabra clave secundaria",
    nivel: secundarias.length && h2.some((t) => secundarias.some((s) => contiene(t, s))) ? "verde" : "amarillo",
    detalle: !secundarias.length ? "Agrega palabras clave secundarias" : !h2.length ? "La nota no tiene subtítulos H2" : undefined,
  });

  reglas.push({
    clave: "imagen_alt",
    texto: "Texto alternativo de la imagen con la palabra clave",
    nivel: d.imagenAlt && clave && contiene(d.imagenAlt, clave) ? "verde" : "amarillo",
    detalle: d.imagenAlt ? undefined : "Sin imagen principal",
  });

  const enlaces = enlacesInternos(d.cuerpo, d.sitio);
  reglas.push({
    clave: "enlaces",
    texto: `Al menos ${SEO_ENLACES_MIN} enlaces a notas o temas del portal`,
    nivel: enlaces >= SEO_ENLACES_MIN ? "verde" : "amarillo",
    detalle: `${enlaces} ${enlaces === 1 ? "enlace" : "enlaces"}`,
  });

  reglas.push({
    clave: "canibalizacion",
    texto: "Ninguna nota de los últimos 30 días usa la misma palabra clave",
    nivel: d.canibalizacion ? "amarillo" : "verde",
    detalle: d.canibalizacion ? `Ya la usa «${d.canibalizacion.titular}»: enlázala o cambia el enfoque` : undefined,
  });

  return reglas;
}

export function seoSinRojos(reglas: ReglaSeo[]): boolean {
  return reglas.every((r) => r.nivel !== "rojo");
}
