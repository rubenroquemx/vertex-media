import { sitemapUrls } from "@/lib/seo/xml";
import { imagenesDeNotas, notasDelMes, paginasDelSitio } from "@/server/portal/sitemaps";
import { noEncontrado, respuestaXml } from "@/server/portal/respuestas-xml";

const MES = /^notas-(\d{4})-(0[1-9]|1[0-2])\.xml$/;

/** /sitemaps/paginas.xml, /sitemaps/imagenes.xml y /sitemaps/notas-AAAA-MM.xml (12.3). */
export async function GET(_: Request, { params }: { params: Promise<{ archivo: string }> }) {
  const { archivo } = await params;
  if (archivo === "paginas.xml") return respuestaXml(sitemapUrls(await paginasDelSitio()));
  if (archivo === "imagenes.xml") return respuestaXml(sitemapUrls(await imagenesDeNotas()));
  const m = MES.exec(archivo);
  if (!m) return noEncontrado();
  const entradas = await notasDelMes(`${m[1]}-${m[2]}`);
  return entradas.length ? respuestaXml(sitemapUrls(entradas)) : noEncontrado();
}

// Se genera en cada solicitud: la construcción (Docker) no tiene variables de entorno ni base de datos.
export const dynamic = "force-dynamic";
