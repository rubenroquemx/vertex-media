import { z } from "zod";

/**
 * Documento TipTap (JSON) de una nota: validación, texto plano, conteo de palabras y tiempo de
 * lectura. Sin dependencias del editor para usarse en el servidor y en pruebas.
 */

export interface NodoTipTap {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  content?: NodoTipTap[];
}

// Tipos de nodo y de marca permitidos en el cuerpo (SPEC 9 y nodos propios del editor).
export const NODOS = [
  "doc", "paragraph", "text", "heading", "bulletList", "orderedList", "listItem", "hardBreak",
  "horizontalRule", "citaDestacada", "imagen", "video", "cajaContexto", "cajaVerificacion", "documento",
] as const;
export const MARCAS = ["bold", "italic", "link"] as const;

const nodo: z.ZodType<NodoTipTap> = z.lazy(() =>
  z.object({
    type: z.enum(NODOS),
    text: z.string().max(20_000).optional(),
    attrs: z.record(z.string(), z.unknown()).optional(),
    marks: z
      .array(z.object({ type: z.enum(MARCAS), attrs: z.record(z.string(), z.unknown()).optional() }))
      .max(10)
      .optional(),
    content: z.array(nodo).max(2_000).optional(),
  }),
);

export const esquemaDocumento = nodo.refine((n) => n.type === "doc", { message: "El cuerpo debe ser un documento." });

export const DOCUMENTO_VACIO: NodoTipTap = { type: "doc", content: [] };

// Nodos cuyo texto no cuenta como "palabras propias" (SPEC 10.5): citas entrecomilladas, por ejemplo.
const BLOQUES_TEXTO = new Set(["paragraph", "heading", "listItem", "citaDestacada", "cajaContexto", "cajaVerificacion"]);

/** Texto plano del documento, un bloque por línea. Incluye atributos de texto de nodos propios. */
export function textoPlano(doc: NodoTipTap): string {
  const lineas: string[] = [];
  const recorrer = (n: NodoTipTap, buffer: string[]) => {
    if (n.type === "text" && n.text) buffer.push(n.text);
    if (n.type === "hardBreak") buffer.push(" ");
    for (const campo of ["titulo", "declaracion", "explicacion", "veredicto", "pie", "autor"]) {
      const v = n.attrs?.[campo];
      if (typeof v === "string" && v.trim()) lineas.push(v.trim());
    }
    if (n.content) {
      if (BLOQUES_TEXTO.has(n.type) && n.type !== "listItem") {
        const propio: string[] = [];
        n.content.forEach((h) => recorrer(h, propio));
        const linea = propio.join("").trim();
        if (linea) lineas.push(linea);
      } else {
        n.content.forEach((h) => recorrer(h, buffer));
      }
    }
  };
  const resto: string[] = [];
  recorrer(doc, resto);
  if (resto.join("").trim()) lineas.push(resto.join("").trim());
  return lineas.join("\n");
}

export function contarPalabras(texto: string): number {
  return texto.split(/\s+/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length;
}

/** Minutos de lectura a 200 palabras por minuto; mínimo 1. */
export function tiempoLectura(texto: string): number {
  return Math.max(1, Math.round(contarPalabras(texto) / 200));
}

/** Marcas que bloquean la publicación (SPEC 7 y 8). */
export const MARCAS_PENDIENTES = /\[(VERIFICAR|FALTA)[^\]]*\]/i;

export function marcasPendientes(...textos: Array<string | null | undefined>): string[] {
  const encontradas = new Set<string>();
  for (const t of textos) {
    for (const m of t?.matchAll(/\[(VERIFICAR|FALTA)[^\]]*\]/gi) ?? []) encontradas.add(m[0]);
  }
  return [...encontradas];
}

/** Párrafos (para colocar el enlace relacionado y la publicidad en fases siguientes). */
export function contarParrafos(doc: NodoTipTap): number {
  return (doc.content ?? []).filter((n) => n.type === "paragraph" && textoPlano({ type: "doc", content: [n] })).length;
}
