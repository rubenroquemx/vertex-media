import type { Metadata } from "next";
import { Persona } from "@/components/portal/Persona";
import { directorio } from "@/server/portal/listados";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";
import s from "@/components/portal/listado.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const sitio = await datosSitio();
  return metadatosPagina({
    titulo: "Quién es quién",
    descripcion: "Fichas de los actores políticos e instituciones de Tabasco y del país, con sus notas.",
    ruta: "/tema",
    medio: sitio.nombre,
  });
}

/** Directorio "Quién es quién" (lienzo v2, anotación 8; PLAN-FASE-2 1.2): personas e instituciones etiquetadas. */
export default async function QuienEsQuien() {
  const lista = await directorio();
  const personas = lista.filter((x) => x.tipo === "PERSONA");
  const instituciones = lista.filter((x) => x.tipo === "INSTITUCION");
  return (
    <div className={s.listado}>
      <header className={s.cabecera}>
        <h1>Quién es quién</h1>
        <div className={s.descripcion}>
          <p>Las personas e instituciones de las que hemos publicado, con su cargo y sus notas.</p>
        </div>
      </header>
      {[
        ["Personas", personas],
        ["Instituciones", instituciones],
      ].map(([titulo, grupo]) =>
        (grupo as typeof lista).length ? (
          <section key={titulo as string} aria-labelledby={`dir-${titulo}`}>
            <h2 id={`dir-${titulo}`} className={s.antetitulo}>
              {titulo as string}
            </h2>
            <ul className={s.personas}>
              {(grupo as typeof lista).map((x) => (
                <Persona
                  key={x.slug}
                  nombre={x.nombre}
                  ruta={`/tema/${x.slug}`}
                  foto={x.foto}
                  lineas={[x.cargo, `${x.notas} ${x.notas === 1 ? "nota" : "notas"}`]}
                />
              ))}
            </ul>
          </section>
        ) : null,
      )}
      {lista.length === 0 ? <p className={s.vacio}>Todavía no hay fichas publicadas.</p> : null}
    </div>
  );
}
