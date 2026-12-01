import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlantillaNota } from "@/components/nota/PlantillaNota";
import { notaPublicada } from "@/server/notas/publico";

const SLUG = /^[a-z0-9-]{1,120}$/;

type Props = { params: Promise<{ seccion: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { seccion, slug } = await params;
  if (!SLUG.test(seccion) || !SLUG.test(slug)) return {};
  const n = await notaPublicada(seccion, slug);
  return n ? { title: `${n.titular} | Vertex`, description: n.bajada ?? undefined } : {};
}

export default async function PaginaNota({ params }: Props) {
  const { seccion, slug } = await params;
  if (!SLUG.test(seccion) || !SLUG.test(slug)) notFound();
  const n = await notaPublicada(seccion, slug);
  if (!n) notFound();
  return <PlantillaNota n={n} />;
}
