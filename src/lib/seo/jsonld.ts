import type { NodoTipTap } from "@/lib/notas/documento";

/**
 * Datos estructurados JSON-LD (SPEC 12.3): NewsArticle, BreadcrumbList, WebSite con búsqueda, Person,
 * NewsMediaOrganization y ClaimReview. Funciones puras: reciben URLs absolutas y fechas ISO.
 */

export type Json = Record<string, unknown>;

/** JSON-LD seguro dentro de <script>: escapa "<", ">" y "&" para que nada cierre la etiqueta (13.1). */
export function serializarJsonLd(datos: Json | Json[]): string {
  return JSON.stringify(datos)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

const abs = (sitio: string, ruta: string) =>
  new URL(ruta, `${sitio.replace(/\/$/, "")}/`).toString();

export interface DatosMedio {
  sitio: string;
  nombre: string;
  /** Logo del medio (D47: ícono provisional mientras no llega el SVG). */
  logo: string;
  redes: string[];
}

export function organizacion(m: DatosMedio): Json {
  return {
    "@type": "NewsMediaOrganization",
    "@id": `${abs(m.sitio, "/")}#organizacion`,
    name: m.nombre,
    url: abs(m.sitio, "/"),
    logo: { "@type": "ImageObject", url: abs(m.sitio, m.logo) },
    ...(m.redes.length ? { sameAs: m.redes } : {}),
    publishingPrinciples: abs(m.sitio, "/politica-editorial"),
    correctionsPolicy: abs(m.sitio, "/correcciones"),
    verificationFactCheckingPolicy: abs(m.sitio, "/como-verificamos"),
    actionableFeedbackPolicy: abs(m.sitio, "/contacto"),
  };
}

export function sitioWeb(m: DatosMedio): Json {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${abs(m.sitio, "/")}#sitio`,
    name: m.nombre,
    url: abs(m.sitio, "/"),
    inLanguage: "es-MX",
    publisher: organizacion(m),
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${abs(m.sitio, "/buscar")}?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function migas(
  sitio: string,
  items: Array<{ nombre: string; ruta: string }>,
): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.nombre,
      item: abs(sitio, it.ruta),
    })),
  };
}

export interface PersonaJsonLd {
  nombre: string;
  ruta: string;
  cargo?: string | null;
  descripcion?: string | null;
  foto?: string | null;
  redes?: string[];
}

export function persona(
  sitio: string,
  p: PersonaJsonLd,
  conContexto = true,
): Json {
  return {
    ...(conContexto ? { "@context": "https://schema.org" } : {}),
    "@type": "Person",
    name: p.nombre,
    url: abs(sitio, p.ruta),
    ...(p.cargo ? { jobTitle: p.cargo } : {}),
    ...(p.descripcion ? { description: p.descripcion } : {}),
    ...(p.foto ? { image: abs(sitio, p.foto) } : {}),
    ...(p.redes?.length ? { sameAs: p.redes } : {}),
  };
}

export interface NotaJsonLd {
  ruta: string;
  titular: string;
  descripcion: string;
  publicadaEn: string;
  actualizadaEn: string | null;
  /** Imagen en 16:9, 4:3 y 1:1 (12.6). */
  imagenes: string[];
  autor: PersonaJsonLd;
  seccion: string | null;
  palabras: string[];
  tipo: string | null;
  cuerpo: NodoTipTap;
}

const TIPO_ARTICULO: Record<string, string> = {
  OPINION: "OpinionNewsArticle",
  ANALISIS: "AnalysisNewsArticle",
};

export function notaNewsArticle(m: DatosMedio, n: NotaJsonLd): Json {
  const url = abs(m.sitio, n.ruta);
  return {
    "@context": "https://schema.org",
    "@type": TIPO_ARTICULO[n.tipo ?? ""] ?? "NewsArticle",
    "@id": `${url}#nota`,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    headline:
      n.titular.length > 110 ? `${n.titular.slice(0, 109)}…` : n.titular,
    description: n.descripcion,
    inLanguage: "es-MX",
    ...(n.imagenes.length
      ? { image: n.imagenes.map((i) => abs(m.sitio, i)) }
      : {}),
    datePublished: n.publicadaEn,
    dateModified: n.actualizadaEn ?? n.publicadaEn,
    author: [persona(m.sitio, n.autor, false)],
    publisher: organizacion(m),
    ...(n.seccion ? { articleSection: n.seccion } : {}),
    ...(n.palabras.length ? { keywords: n.palabras.join(", ") } : {}),
    isAccessibleForFree: true,
  };
}

const CALIFICACION: Record<string, { valor: number; nombre: string }> = {
  VERDADERO: { valor: 3, nombre: "Verdadero" },
  ENGANOSO: { valor: 2, nombre: "Engañoso" },
  FALSO: { valor: 1, nombre: "Falso" },
};

/** ClaimReview de cada caja de verificación con veredicto (solo en notas de Verificación). */
export function verificaciones(m: DatosMedio, n: NotaJsonLd): Json[] {
  if (n.tipo !== "VERIFICACION") return [];
  const cajas: NodoTipTap[] = [];
  const recorrer = (x: NodoTipTap) => {
    if (x.type === "cajaVerificacion") cajas.push(x);
    x.content?.forEach(recorrer);
  };
  recorrer(n.cuerpo);
  return cajas.flatMap((c) => {
    const cal = CALIFICACION[String(c.attrs?.veredicto ?? "")];
    const declaracion = String(c.attrs?.declaracion ?? "").trim();
    if (!cal || !declaracion) return [];
    return [
      {
        "@context": "https://schema.org",
        "@type": "ClaimReview",
        url: abs(m.sitio, n.ruta),
        claimReviewed: declaracion,
        datePublished: n.publicadaEn,
        author: organizacion(m),
        reviewRating: {
          "@type": "Rating",
          ratingValue: cal.valor,
          bestRating: 3,
          worstRating: 1,
          alternateName: cal.nombre,
        },
      },
    ];
  });
}
