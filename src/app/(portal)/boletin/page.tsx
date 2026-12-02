import type { Metadata } from "next";
import { FormBoletin } from "@/components/portal/boletin/FormBoletin";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";
import s from "@/components/portal/boletin/boletin.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const sitio = await datosSitio();
  return metadatosPagina({
    titulo: "La síntesis de las 7:00",
    descripcion: "El boletín de política nacional y de Tabasco, de lunes a viernes a las 7:00.",
    ruta: "/boletin",
    medio: sitio.nombre,
  });
}

/** Página del boletín (también recibe el error del formulario sin JavaScript). */
export default async function Boletin({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const sitio = await datosSitio();
  return (
    <div className={s.pagina}>
      <h1>La síntesis de las 7:00</h1>
      <p>Lo esencial de la política nacional y de Tabasco, en tu correo de lunes a viernes. Gratis y sin publicidad invasiva.</p>
      {typeof error === "string" ? <p role="alert">{error.slice(0, 200)}</p> : null}
      <FormBoletin variante="claro" titulo="Suscríbete" descripcion="Elige qué cobertura quieres recibir." whatsapp={sitio.whatsapp} />
    </div>
  );
}
