import { indiceSitemaps } from "@/lib/seo/xml";
import { abs, mesesConNotas } from "@/server/portal/sitemaps";
import { respuestaXml } from "@/server/portal/respuestas-xml";

/** Índice de sitemaps (12.3): noticias, páginas, imágenes y uno por mes de notas. */
export async function GET() {
  const meses = await mesesConNotas();
  return respuestaXml(
    indiceSitemaps([
      { url: abs("/sitemap-news.xml") },
      { url: abs("/sitemaps/paginas.xml") },
      { url: abs("/sitemaps/imagenes.xml") },
      ...meses.map((m) => ({ url: abs(`/sitemaps/notas-${m.mes}.xml`), lastmod: m.ultima })),
    ]),
  );
}

// Se genera en cada solicitud: la construcción (Docker) no tiene variables de entorno ni base de datos.
export const dynamic = "force-dynamic";
