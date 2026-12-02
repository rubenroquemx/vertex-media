import { notFound } from "next/navigation";
import { z } from "zod";
import { PlantillaNota } from "@/components/nota/PlantillaNota";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { notaParaVistaPrevia } from "@/server/notas/publico";
import s from "./vista.module.css";

export const metadata = { title: "Vista previa", robots: { index: false, follow: false } };

/** Vista previa de cualquier nota del panel, en ancho de escritorio o de celular. */
export default async function VistaPrevia({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ancho?: string }>;
}) {
  await requerirSesion();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const n = await notaParaVistaPrevia(id);
  if (!n) notFound();
  const movil = (await searchParams).ancho === "movil";
  return (
    <div className={s.fondo}>
      <nav className={s.barra} aria-label="Vista previa">
        <strong>Vista previa</strong>
        <a href={`?ancho=escritorio`} aria-current={!movil ? "page" : undefined}>
          Escritorio
        </a>
        <a href={`?ancho=movil`} aria-current={movil ? "page" : undefined}>
          Celular
        </a>
      </nav>
      <div className={movil ? s.movil : s.escritorio}>
        <PlantillaNota n={n} vistaPrevia />
      </div>
    </div>
  );
}
