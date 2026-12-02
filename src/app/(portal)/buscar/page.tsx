import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { CampoBusqueda } from "@/components/portal/CampoBusqueda";
import { Listado } from "@/components/portal/Listado";
import { quisisteDecir } from "@/lib/sugerencias";
import { LIMITES } from "@/server/seguridad/limites";
import { dentroDelLimite } from "@/server/portal/lector";
import { BUSQUEDA_MAX, buscarNotas, paginaValida, vocabulario } from "@/server/portal/listados";
import { datosSitio } from "@/server/portal/sitio";
import s from "@/components/portal/listado.module.css";

type Props = { searchParams: Promise<{ q?: string; pagina?: string }> };

// La búsqueda no se indexa (12.3).
export async function generateMetadata(): Promise<Metadata> {
  const sitio = await datosSitio();
  return { title: { absolute: `Buscar | ${sitio.nombre}` }, robots: { index: false, follow: true } };
}

export default async function Buscar({ searchParams }: Props) {
  const p = await searchParams;
  const q = (typeof p.q === "string" ? p.q : "").trim().slice(0, BUSQUEDA_MAX);
  const n = paginaValida(p.pagina);
  if (q && !(await dentroDelLimite(await headers(), LIMITES.busqueda))) {
    return (
      <div className={s.listado}>
        <h1>Buscar</h1>
        <p role="alert">Hiciste muchas búsquedas seguidas. Espera un minuto e inténtalo de nuevo.</p>
      </div>
    );
  }
  const pagina = q ? await buscarNotas(q, n) : { total: 0, pagina: 1, paginas: 1, notas: [] };
  const sugerida = q && pagina.total === 0 ? quisisteDecir(q, await vocabulario()) : null;
  return (
    <Listado
      titulo={q ? `Resultados para “${q}”` : "Buscar"}
      cabecera={
        <>
          <CampoBusqueda inicial={q} />
          {q ? (
            <p aria-live="polite">
              {pagina.total === 0 ? "No encontramos notas." : `${pagina.total} ${pagina.total === 1 ? "nota" : "notas"}`}
            </p>
          ) : null}
          {sugerida ? (
            <p className={s.quisiste}>
              ¿Quisiste decir <Link href={`/buscar?q=${encodeURIComponent(sugerida)}`}>{sugerida}</Link>?
            </p>
          ) : null}
        </>
      }
      pagina={pagina}
      ruta="/buscar"
      consulta={q ? { q } : {}}
      vacio={q ? "Prueba con otras palabras, el nombre de una persona o un municipio." : "Escribe lo que buscas."}
    />
  );
}
