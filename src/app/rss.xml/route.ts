import { rss } from "@/lib/seo/xml";
import { abs, itemsRss } from "@/server/portal/sitemaps";
import { datosSitio } from "@/server/portal/sitio";
import { respuestaXml } from "@/server/portal/respuestas-xml";

/** RSS de todo el portal (12.3, 14.4). */
export async function GET() {
  const [items, sitio] = await Promise.all([itemsRss(null), datosSitio()]);
  return respuestaXml(
    rss(
      {
        titulo: sitio.nombre,
        url: abs("/"),
        feedUrl: abs("/rss.xml"),
        descripcion: "Noticias de política nacional y de Tabasco.",
      },
      items,
    ),
    "application/rss+xml",
  );
}

// Se genera en cada solicitud: la construcción (Docker) no tiene variables de entorno ni base de datos.
export const dynamic = "force-dynamic";
