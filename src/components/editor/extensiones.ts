import { Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

/**
 * Extensiones del editor de notas (SPEC 9). Los nombres de nodo coinciden con la lista blanca de
 * `src/lib/notas/documento.ts`; el servidor rechaza cualquier otro.
 */

const atributo = (nombre: string) => ({
  default: null,
  parseHTML: (el: HTMLElement) => el.getAttribute(`data-${nombre}`),
  renderHTML: (attrs: Record<string, unknown>) => (attrs[nombre] ? { [`data-${nombre}`]: String(attrs[nombre]) } : {}),
});

function bloqueAtomico(nombre: string, campos: string[], etiqueta: (a: Record<string, unknown>) => string) {
  return Node.create({
    name: nombre,
    group: "block",
    atom: true,
    selectable: true,
    draggable: true,
    addAttributes() {
      return Object.fromEntries(campos.map((c) => [c, atributo(c)]));
    },
    parseHTML() {
      return [{ tag: `div[data-tipo="${nombre}"]` }];
    },
    renderHTML({ HTMLAttributes, node }) {
      return [
        "div",
        mergeAttributes(HTMLAttributes, { "data-tipo": nombre, class: `bloque-editor bloque-${nombre}`, contenteditable: "false" }),
        etiqueta(node.attrs),
      ];
    },
  });
}

export const CitaDestacada = Node.create({
  name: "citaDestacada",
  group: "block",
  content: "text*",
  defining: true,
  addAttributes() {
    return { autor: atributo("autor") };
  },
  parseHTML() {
    return [{ tag: "blockquote.cita-destacada" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["blockquote", mergeAttributes(HTMLAttributes, { class: "cita-destacada" }), 0];
  },
});

export const Imagen = bloqueAtomico("imagen", ["mediaId", "src", "alt", "credito", "pie"], (a) => `🖼 Imagen: ${a.alt ?? ""}`);
export const Video = bloqueAtomico("video", ["url"], (a) => `▶ Video: ${a.url ?? ""}`);
export const CajaContexto = bloqueAtomico("cajaContexto", ["titulo", "url"], (a) => `↗ Contexto: ${a.titulo ?? ""}`);
export const CajaVerificacion = bloqueAtomico(
  "cajaVerificacion",
  ["veredicto", "declaracion", "explicacion"],
  (a) => `✓ Verificación (${a.veredicto ?? ""}): ${a.declaracion ?? ""}`,
);
export const Documento = bloqueAtomico("documento", ["titulo", "url"], (a) => `📄 Documento: ${a.titulo ?? ""}`);

export const extensiones = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    blockquote: false,
    codeBlock: false,
    code: false,
    strike: false,
    underline: false,
    link: {
      openOnClick: false,
      autolink: true,
      protocols: ["https", "mailto"],
      HTMLAttributes: { rel: "noopener noreferrer" },
      isAllowedUri: (url, ctx) => /^(https:|mailto:|\/)/i.test(url) && ctx.defaultValidate(url),
    },
  }),
  CitaDestacada,
  Imagen,
  Video,
  CajaContexto,
  CajaVerificacion,
  Documento,
];
