import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { anunciosVigentes } from "@/server/portal/anuncios";
import { env } from "@/server/env";
import { Listado } from "@/components/portal/Listado";
import { municipioPorSlug, notasDe, paginaValida } from "@/server/portal/listados";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";

const SLUG = /^[a-z0-9-]{1,80}$/;
type Props = { params: Promise<{ municipio: string }>; searchParams: Promise<{ pagina?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { municipio } = await params;
  const m = SLUG.test(municipio) ? await municipioPorSlug(municipio) : null;
  if (!m) return {};
  const sitio = await datosSitio();
  return metadatosPagina({
    titulo: `${m.nombre}, Tabasco`,
    descripcion: `Noticias de ${m.nombre}: presidencia municipal, cabildo, obras y política local.`,
    ruta: `/tabasco/${m.slug}`,
    medio: sitio.nombre,
  });
}

export default async function Municipio({ params, searchParams }: Props) {
  const { municipio } = await params;
  if (!SLUG.test(municipio)) notFound();
  const m = await municipioPorSlug(municipio);
  if (!m) notFound();
  const [pagina, anuncios] = await Promise.all([notasDe({ municipio: m.slug }, paginaValida((await searchParams).pagina)), anunciosVigentes()]);
  return (
    <Listado
      titulo={m.nombre}
      antetitulo={<Link href="/tabasco">◆ Tabasco</Link>}
      descripcion={<p>Presidencia municipal, cabildo, obras y política de {m.nombre}.</p>}
      pagina={pagina}
      ruta={`/tabasco/${m.slug}`}
      publicidad={{ anuncios, adsense: env().ADSENSE_CLIENTE, cobertura: "TABASCO" }}
      vacio={`Todavía no hay notas de ${m.nombre}.`}
    />
  );
}
