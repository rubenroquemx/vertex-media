import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlantillaNota } from "@/components/nota/PlantillaNota";
import { glosario, notaPublicada, notasRelacionadas } from "@/server/notas/publico";
import { masLeidas } from "@/server/portal/lecturas";
import { datosSitio } from "@/server/portal/sitio";
import { metadatosNota } from "@/server/portal/metadatos";
import { anunciosVigentes, avisosVigentes } from "@/server/portal/anuncios";
import { env } from "@/server/env";

const SLUG = /^[a-z0-9-]{1,120}$/;

type Props = { params: Promise<{ seccion: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { seccion, slug } = await params;
  if (!SLUG.test(seccion) || !SLUG.test(slug)) return {};
  const [n, sitio] = await Promise.all([notaPublicada(seccion, slug), datosSitio()]);
  return n ? metadatosNota(n, sitio.nombre) : {};
}

export default async function PaginaNota({ params }: Props) {
  const { seccion, slug } = await params;
  if (!SLUG.test(seccion) || !SLUG.test(slug)) notFound();
  const n = await notaPublicada(seccion, slug);
  if (!n) notFound();
  const [rel, leidas, terminos, anuncios, avisos] = await Promise.all([
    notasRelacionadas(
      n.id,
      n.etiquetas.map((t) => t.id),
      n.cobertura,
    ),
    masLeidas(5),
    glosario(),
    anunciosVigentes(),
    avisosVigentes(),
  ]);
  return (
    <PlantillaNota
      n={n}
      extras={{
        ...rel,
        masLeidas: leidas.filter((t) => t.id !== n.id).slice(0, 5),
        glosario: terminos,
        anuncios,
        avisos,
        adsense: env().ADSENSE_CLIENTE,
      }}
    />
  );
}
