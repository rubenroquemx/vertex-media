/**
 * Sitemaps y RSS (SPEC 12.3 y 14.4). Funciones puras que arman XML a partir de URLs absolutas y fechas ISO.
 * Sitemap de noticias con el formato de Google: solo notas de las últimas 48 h y máximo 1,000 por archivo.
 */

export function escaparXml(t: string): string {
  return (
    t
      // Caracteres de control que XML 1.0 no acepta.
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;")
  );
}

const CABECERA = '<?xml version="1.0" encoding="UTF-8"?>';
export const MAX_NOTICIAS = 1000;
export const HORAS_NOTICIAS = 48;

/** Fecha ISO 8601 con el desfase de Ciudad de México (2.: "-06:00"). */
export function fechaCdmx(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "00";
  const local = Date.UTC(+p("year"), +p("month") - 1, +p("day"), +p("hour"), +p("minute"), +p("second"));
  const min = Math.round((local - Math.floor(d.getTime() / 1000) * 1000) / 60_000);
  const signo = min >= 0 ? "+" : "-";
  const abs = Math.abs(min);
  const desfase = `${signo}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  return `${p("year")}-${p("month")}-${p("day")}T${p("hour")}:${p("minute")}:${p("second")}${desfase}`;
}

export function indiceSitemaps(sitemaps: Array<{ url: string; lastmod?: string | null }>): string {
  return [
    CABECERA,
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...sitemaps.map(
      (s) => `<sitemap><loc>${escaparXml(s.url)}</loc>${s.lastmod ? `<lastmod>${fechaCdmx(s.lastmod)}</lastmod>` : ""}</sitemap>`,
    ),
    "</sitemapindex>",
  ].join("\n");
}

export interface EntradaSitemap {
  url: string;
  lastmod?: string | null;
  imagenes?: Array<{ url: string; titulo?: string | null }>;
}

export function sitemapUrls(entradas: EntradaSitemap[]): string {
  const conImagenes = entradas.some((e) => e.imagenes?.length);
  return [
    CABECERA,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${conImagenes ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : ""}>`,
    ...entradas.map(
      (e) =>
        `<url><loc>${escaparXml(e.url)}</loc>${e.lastmod ? `<lastmod>${fechaCdmx(e.lastmod)}</lastmod>` : ""}${(e.imagenes ?? [])
          .map((i) => `<image:image><image:loc>${escaparXml(i.url)}</image:loc></image:image>`)
          .join("")}</url>`,
    ),
    "</urlset>",
  ].join("\n");
}

export interface EntradaNoticia {
  url: string;
  titulo: string;
  publicadaEn: string;
}

export function sitemapNoticias(medio: string, notas: EntradaNoticia[]): string {
  return [
    CABECERA,
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
    ...notas
      .slice(0, MAX_NOTICIAS)
      .map(
        (n) =>
          `<url><loc>${escaparXml(n.url)}</loc><news:news><news:publication><news:name>${escaparXml(medio)}</news:name><news:language>es</news:language></news:publication><news:publication_date>${fechaCdmx(n.publicadaEn)}</news:publication_date><news:title>${escaparXml(n.titulo)}</news:title></news:news></url>`,
      ),
    "</urlset>",
  ].join("\n");
}

export interface ItemRss {
  url: string;
  titulo: string;
  descripcion: string | null;
  publicadaEn: string;
  autor: string;
  categoria: string | null;
  imagen: { url: string; ancho: number; alto: number } | null;
}

/** RFC 822 en la zona de Ciudad de México, como piden los lectores de RSS. */
export function fechaRss(iso: string): string {
  const d = new Date(iso);
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Mexico_City",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const p = (t: string) => f.find((x) => x.type === t)?.value ?? "";
  const desfase = fechaCdmx(d).slice(-6).replace(":", "");
  return `${p("weekday")}, ${p("day")} ${p("month")} ${p("year")} ${p("hour")}:${p("minute")}:${p("second")} ${desfase}`;
}

export function rss(canal: { titulo: string; url: string; feedUrl: string; descripcion: string }, items: ItemRss[]): string {
  return [
    CABECERA,
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">',
    "<channel>",
    `<title>${escaparXml(canal.titulo)}</title>`,
    `<link>${escaparXml(canal.url)}</link>`,
    `<description>${escaparXml(canal.descripcion)}</description>`,
    "<language>es-MX</language>",
    `<atom:link href="${escaparXml(canal.feedUrl)}" rel="self" type="application/rss+xml"/>`,
    ...(items[0] ? [`<lastBuildDate>${fechaRss(items[0].publicadaEn)}</lastBuildDate>`] : []),
    ...items.map((i) =>
      [
        "<item>",
        `<title>${escaparXml(i.titulo)}</title>`,
        `<link>${escaparXml(i.url)}</link>`,
        `<guid isPermaLink="true">${escaparXml(i.url)}</guid>`,
        `<pubDate>${fechaRss(i.publicadaEn)}</pubDate>`,
        `<dc:creator>${escaparXml(i.autor)}</dc:creator>`,
        i.categoria ? `<category>${escaparXml(i.categoria)}</category>` : "",
        i.descripcion ? `<description>${escaparXml(i.descripcion)}</description>` : "",
        i.imagen
          ? `<media:content url="${escaparXml(i.imagen.url)}" medium="image" width="${i.imagen.ancho}" height="${i.imagen.alto}"/>`
          : "",
        "</item>",
      ].join(""),
    ),
    "</channel>",
    "</rss>",
  ].join("\n");
}
