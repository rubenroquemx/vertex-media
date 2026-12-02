import { rss } from "@/lib/seo/xml";
import { abs, itemsRss, type FiltroRss } from "@/server/portal/sitemaps";
import { datosSitio } from "@/server/portal/sitio";
import { noEncontrado, respuestaXml } from "@/server/portal/respuestas-xml";

const ARCHIVO = /^([a-z0-9-]{1,120})\.xml$/;

/** RSS por cobertura (/rss/nacional.xml, /rss/tabasco.xml) y por sección (/rss/[seccion].xml) (12.3). */
export async function GET(_: Request, { params }: { params: Promise<{ archivo: string }> }) {
  const m = ARCHIVO.exec((await params).archivo);
  if (!m) return noEncontrado();
  const clave = m[1]!;
  const sitio = await datosSitio();
  let filtro: FiltroRss;
  let nombre: string;
  let ruta: string;
  if (clave === "nacional" || clave === "tabasco") {
    filtro = { cobertura: clave === "nacional" ? "NACIONAL" : "TABASCO" };
    nombre = clave === "nacional" ? "Nacional" : "Tabasco";
    ruta = `/${clave}`;
  } else {
    const seccion = sitio.secciones.find((s) => s.slug === clave);
    if (!seccion) return noEncontrado();
    filtro = { seccion: seccion.slug };
    nombre = seccion.nombre;
    ruta = `/${seccion.slug}`;
  }
  const items = await itemsRss(filtro);
  return respuestaXml(
    rss(
      {
        titulo: `${nombre} | ${sitio.nombre}`,
        url: abs(ruta),
        feedUrl: abs(`/rss/${clave}.xml`),
        descripcion: `${nombre}: noticias de ${sitio.nombre}.`,
      },
      items,
    ),
    "application/rss+xml",
  );
}

// Se genera en cada solicitud: la construcción (Docker) no tiene variables de entorno ni base de datos.
export const dynamic = "force-dynamic";
