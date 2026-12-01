import sanitizeHtml from "sanitize-html";

/**
 * Limpieza de HTML con lista blanca (13.1). Todo HTML del editor o de la IA pasa por aquí antes de
 * guardarse o mostrarse. Nada se inserta como HTML sin limpiar.
 */

const EMBEDS_PERMITIDOS = ["www.youtube-nocookie.com", "www.youtube.com", "platform.twitter.com", "www.facebook.com"];

const OPCIONES: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "h2", "h3", "strong", "em", "a", "ul", "ol", "li", "blockquote", "figure", "figcaption",
    "img", "picture", "source", "iframe", "aside", "div", "span", "br", "hr",
  ],
  allowedAttributes: {
    a: ["href", "rel", "target"],
    img: ["src", "srcset", "sizes", "alt", "width", "height", "loading", "decoding"],
    source: ["srcset", "type", "sizes"],
    iframe: ["src", "title", "width", "height", "allow", "allowfullscreen", "loading"],
    aside: ["class", "data-tipo", "data-veredicto"],
    div: ["class", "data-tipo"],
    span: ["class"],
    blockquote: ["class"],
    figure: ["class"],
  },
  allowedSchemes: ["https", "mailto"],
  allowedSchemesByTag: { a: ["https", "http", "mailto"], img: ["https", "http"] },
  allowProtocolRelative: false,
  allowedIframeHostnames: EMBEDS_PERMITIDOS,
  allowedClasses: {
    aside: ["caja-contexto", "caja-verificacion"],
    div: ["video", "documento"],
    blockquote: ["cita-destacada"],
    figure: ["imagen"],
    span: ["veredicto"],
  },
  transformTags: {
    a: (tagName, attribs) => {
      const externo = /^https?:\/\//i.test(attribs.href ?? "");
      return {
        tagName,
        attribs: externo ? { ...attribs, rel: "noopener noreferrer", target: "_blank" } : attribs,
      };
    },
  },
  disallowedTagsMode: "discard",
};

export function limpiarHtml(html: string): string {
  return sanitizeHtml(html, OPCIONES);
}

/** Texto plano sin ninguna etiqueta (títulos, campos sencillos). */
export function soloTexto(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).trim();
}

/** JSON seguro para <script type="application/ld+json"> (12.3): escapa "<" para no cerrar la etiqueta. */
export function jsonParaScript(datos: unknown): string {
  const BARRA = String.fromCharCode(92);
  return JSON.stringify(datos)
    .replace(/</g, `${BARRA}u003c`)
    .replace(new RegExp(String.fromCharCode(0x2028), "g"), `${BARRA}u2028`)
    .replace(new RegExp(String.fromCharCode(0x2029), "g"), `${BARRA}u2029`);
}

// Claves que nunca se guardan en bitácoras ni registros, aunque alguien las pase por error (13.1).
const CLAVES_SECRETAS = /pass|token|secret|totp|codigo|cookie|hash/i;

export function quitarSecretos(datos: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(datos).filter(([k]) => !CLAVES_SECRETAS.test(k)));
}
