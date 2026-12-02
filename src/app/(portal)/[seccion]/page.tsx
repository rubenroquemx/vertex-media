import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Listado } from "@/components/portal/Listado";
import { notasDe, paginaValida, seccionPorSlug } from "@/server/portal/listados";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";

const SLUG = /^[a-z0-9-]{1,120}$/;
type Props = { params: Promise<{ seccion: string }>; searchParams: Promise<{ pagina?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { seccion } = await params;
  const s = SLUG.test(seccion) ? await seccionPorSlug(seccion) : null;
  if (!s) return {};
  const sitio = await datosSitio();
  return metadatosPagina({ titulo: s.nombre, descripcion: `${s.nombre}: notas de ${sitio.nombre}.`, ruta: `/${s.slug}`, medio: sitio.nombre });
}

export default async function Seccion({ params, searchParams }: Props) {
  const { seccion } = await params;
  if (!SLUG.test(seccion)) notFound();
  const s = await seccionPorSlug(seccion);
  if (!s) notFound();
  const pagina = await notasDe({ seccion: s.slug }, paginaValida((await searchParams).pagina));
  return <Listado titulo={s.nombre} antetitulo="Sección" pagina={pagina} ruta={`/${s.slug}`} />;
}
