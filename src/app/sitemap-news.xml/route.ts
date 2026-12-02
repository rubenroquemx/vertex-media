import { sitemapNoticias } from "@/lib/seo/xml";
import { notasRecientes } from "@/server/portal/sitemaps";
import { datosSitio } from "@/server/portal/sitio";
import { respuestaXml } from "@/server/portal/respuestas-xml";

/** Sitemap de Google Noticias (14.4): últimas 48 h, sin Breves, máximo 1,000. */
export async function GET() {
  const [notas, sitio] = await Promise.all([notasRecientes(), datosSitio()]);
  return respuestaXml(sitemapNoticias(sitio.nombre, notas));
}

// Se genera en cada solicitud: la construcción (Docker) no tiene variables de entorno ni base de datos.
export const dynamic = "force-dynamic";
