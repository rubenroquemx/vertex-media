import { contarPalabras, type NodoTipTap } from "./documento";

/**
 * La lectura de Vertex (10.4) y el piso de palabras propias (10.5). Funciones puras.
 */

export const PISO_PALABRAS = 300;
export const POR_QUE_TE_IMPORTA_MAX = 200;

/** Grupos de "A quién afecta" (10.4): máximo 4 por nota. Cada uno con ícono de texto y palabra. */
export const GRUPOS_AFECTADOS = {
  bolsillo: { texto: "Tu bolsillo", icono: "$" },
  servicios: { texto: "Servicios públicos", icono: "⚙" },
  seguridad: { texto: "Seguridad", icono: "⛨" },
  municipio: { texto: "Tu municipio", icono: "◆" },
  elecciones: { texto: "Elecciones 2027", icono: "☑" },
  congreso: { texto: "Congreso", icono: "⚖" },
  empresas: { texto: "Empresas", icono: "▣" },
  campo: { texto: "Campo", icono: "❀" },
} as const;

export type GrupoAfectado = keyof typeof GRUPOS_AFECTADOS;
export const MAX_GRUPOS = 4;

export function esGrupo(v: string): v is GrupoAfectado {
  return Object.hasOwn(GRUPOS_AFECTADOS, v);
}

// Nodos cuyo texto no es redacción propia: citas destacadas, cajas de verificación (la declaración
// es de otra persona), cajas de contexto (enlace a otra nota) y documentos adjuntos.
const NO_PROPIOS = new Set(["citaDestacada", "cajaVerificacion", "cajaContexto", "documento", "imagen", "video"]);

/** Quita lo que va entre comillas (“…”, "…", «…»): son citas, no redacción propia. */
export function sinCitas(texto: string): string {
  return texto.replace(/“[^”]*”/g, " ").replace(/«[^»]*»/g, " ").replace(/"[^"]*"/g, " ");
}

/** Palabras propias del cuerpo: sin citas entrecomilladas ni bloques que no son redacción propia. */
export function palabrasPropias(doc: NodoTipTap): number {
  let total = 0;
  const recorrer = (n: NodoTipTap) => {
    if (NO_PROPIOS.has(n.type)) return;
    if (n.type === "paragraph" || n.type === "heading") {
      const t: string[] = [];
      const juntar = (h: NodoTipTap) => {
        if (h.type === "text" && h.text) t.push(h.text);
        if (h.type === "hardBreak") t.push(" ");
        h.content?.forEach(juntar);
      };
      n.content?.forEach(juntar);
      total += contarPalabras(sinCitas(t.join("")));
      return;
    }
    n.content?.forEach(recorrer);
  };
  recorrer(doc);
  return total;
}

/** Texto equivalente de una barra de impacto para lectores de pantalla: "Impacto en Tabasco: 3 de 5". */
export function textoImpacto(donde: "Tabasco" | "nacional", nivel: number): string {
  return donde === "Tabasco" ? `Impacto en Tabasco: ${nivel} de 5` : `Impacto nacional: ${nivel} de 5`;
}

export interface ConteoEnfoques {
  total: number;
  favorable: number;
  neutral: number;
  critico: number;
  /** Hacia dónde se inclina la cobertura; null si hay empate entre favorable y crítico. */
  inclinacion: "favorable" | "critico" | null;
}

/** "Cómo lo cuentan los medios": se muestra solo con 3 fuentes clasificadas o más (10.4). */
export const MIN_FUENTES_ENFOQUE = 3;

export function contarEnfoques(enfoques: Array<"FAVORABLE" | "NEUTRAL" | "CRITICO">): ConteoEnfoques | null {
  if (enfoques.length < MIN_FUENTES_ENFOQUE) return null;
  const favorable = enfoques.filter((e) => e === "FAVORABLE").length;
  const critico = enfoques.filter((e) => e === "CRITICO").length;
  return {
    total: enfoques.length,
    favorable,
    neutral: enfoques.length - favorable - critico,
    critico,
    inclinacion: favorable > critico ? "favorable" : critico > favorable ? "critico" : null,
  };
}
