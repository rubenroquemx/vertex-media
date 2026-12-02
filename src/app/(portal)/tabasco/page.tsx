import type { Metadata } from "next";
import Link from "next/link";
import { anunciosVigentes } from "@/server/portal/anuncios";
import { env } from "@/server/env";
import { Listado } from "@/components/portal/Listado";
import { MapaTabasco } from "@/components/portal/MapaTabasco";
import { notasDe, paginaValida } from "@/server/portal/listados";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";
import s from "@/components/portal/listado.module.css";

type Props = { searchParams: Promise<{ pagina?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const sitio = await datosSitio();
  return metadatosPagina({
    titulo: "Tabasco",
    descripcion: "Política de Tabasco: Congreso del estado, gobierno estatal y los 17 municipios.",
    ruta: "/tabasco",
    medio: sitio.nombre,
  });
}

export default async function Tabasco({ searchParams }: Props) {
  const n = paginaValida((await searchParams).pagina);
  const [pagina, sitio, anuncios] = await Promise.all([notasDe({ cobertura: "TABASCO" }, n), datosSitio(), anunciosVigentes()]);
  return (
    <Listado
      titulo="Tabasco"
      antetitulo="◆ Cobertura"
      descripcion={<p>Congreso del estado, gobierno estatal y lo que pasa en tus 17 municipios.</p>}
      cabecera={
        n === 1 ? (
          <section className={s.municipios} aria-labelledby="municipios-titulo">
            <MapaTabasco titulo="Mapa esquemático de los 17 municipios de Tabasco" enlaces />
            <div>
              <h2 id="municipios-titulo" className={s.antetitulo}>
                Elige tu municipio
              </h2>
              <ul className={s.listaMunicipios}>
                {sitio.municipios.map((m) => (
                  <li key={m.slug}>
                    <Link href={`/tabasco/${m.slug}`}>{m.nombre}</Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null
      }
      pagina={pagina}
      ruta="/tabasco"
      publicidad={{ anuncios, adsense: env().ADSENSE_CLIENTE, cobertura: "TABASCO" }}
    />
  );
}
