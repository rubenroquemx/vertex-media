import type { Metadata } from "next";
import Link from "next/link";
import { formatearFechaHora } from "@/lib/fechas";
import { correccionesPublicas } from "@/server/notas/publico";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";
import s from "@/components/portal/listado.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const sitio = await datosSitio();
  return metadatosPagina({
    titulo: "Correcciones y aclaraciones",
    descripcion: `Registro público de las correcciones de ${sitio.nombre}.`,
    ruta: "/correcciones",
    medio: sitio.nombre,
  });
}

/** Correcciones (SPEC 9 y 14.1): política y registro público, lo más reciente arriba. Lo genera el sistema. */
export default async function Correcciones() {
  const lista = await correccionesPublicas();
  return (
    <div className={s.pagina}>
      <h1>Correcciones y aclaraciones</h1>
      <p>
        Cuando nos equivocamos, lo corregimos en la nota y lo registramos aquí. Cada corrección dice qué cambió y cuándo; en la nota
        aparece en «Ver cambios». Si ves un error, escríbenos desde la página de contacto.
      </p>
      {lista.length === 0 ? (
        <p className={s.vacio}>Aún no hay correcciones publicadas.</p>
      ) : (
        <ol className={s.lineaTiempo}>
          {lista.map((c, i) => (
            <li key={i}>
              <time dateTime={c.createdAt}>{formatearFechaHora(new Date(c.createdAt))}</time>
              {c.article.seccion ? <Link href={`/${c.article.seccion.slug}/${c.article.slug}`}>{c.article.titular}</Link> : <span>{c.article.titular}</span>}
              <span>{c.textoCorreccion}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
