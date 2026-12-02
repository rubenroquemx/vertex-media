import type { Metadata } from "next";
import { Listado } from "@/components/portal/Listado";
import { notasDe, paginaValida } from "@/server/portal/listados";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";

type Props = { searchParams: Promise<{ pagina?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const sitio = await datosSitio();
  return metadatosPagina({ titulo: "Nacional", descripcion: "Política nacional: Congreso, gobierno federal, elecciones y partidos.", ruta: "/nacional", medio: sitio.nombre });
}

export default async function Nacional({ searchParams }: Props) {
  const pagina = await notasDe({ cobertura: "NACIONAL" }, paginaValida((await searchParams).pagina));
  return (
    <Listado
      titulo="Nacional"
      antetitulo="● Cobertura"
      descripcion={<p>Política nacional: Congreso de la Unión, gobierno federal, elecciones y partidos.</p>}
      pagina={pagina}
      ruta="/nacional"
    />
  );
}
