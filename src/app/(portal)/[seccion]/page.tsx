import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { anunciosVigentes } from "@/server/portal/anuncios";
import { env } from "@/server/env";
import { Listado } from "@/components/portal/Listado";
import { PaginaFija } from "@/components/portal/PaginaFija";
import { notasDe, paginaValida, seccionPorSlug } from "@/server/portal/listados";
import { metadatosPagina } from "@/server/portal/metadatos";
import { paginaPublica } from "@/server/portal/paginas";
import { datosSitio } from "@/server/portal/sitio";

const SLUG = /^[a-z0-9-]{1,120}$/;
type Props = { params: Promise<{ seccion: string }>; searchParams: Promise<{ pagina?: string }> };

/** Una sección (Congresos, Opinión…) o, si no es sección, una página institucional o legal publicada (14.1). */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { seccion } = await params;
  if (!SLUG.test(seccion)) return {};
  const sitio = await datosSitio();
  const s = await seccionPorSlug(seccion);
  if (s) return metadatosPagina({ titulo: s.nombre, descripcion: `${s.nombre}: notas de ${sitio.nombre}.`, ruta: `/${s.slug}`, medio: sitio.nombre });
  const p = await paginaPublica(seccion);
  return p ? metadatosPagina({ titulo: p.titulo, descripcion: `${p.titulo} de ${sitio.nombre}.`, ruta: `/${p.slug}`, medio: sitio.nombre }) : {};
}

export default async function Seccion({ params, searchParams }: Props) {
  const { seccion } = await params;
  if (!SLUG.test(seccion)) notFound();
  const s = await seccionPorSlug(seccion);
  if (!s) {
    const p = await paginaPublica(seccion);
    if (!p) notFound();
    return <PaginaFija pagina={p} />;
  }
  const [pagina, anuncios] = await Promise.all([notasDe({ seccion: s.slug }, paginaValida((await searchParams).pagina)), anunciosVigentes()]);
  return (
    <Listado
      titulo={s.nombre}
      antetitulo="Sección"
      pagina={pagina}
      ruta={`/${s.slug}`}
      publicidad={{ anuncios, adsense: env().ADSENSE_CLIENTE, seccion: s.slug }}
    />
  );
}
