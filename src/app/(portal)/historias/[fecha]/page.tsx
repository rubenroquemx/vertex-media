import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cargarArchivo } from "@/server/historias";
import { enCache } from "@/server/portal/cache";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";
import l from "@/components/portal/listado.module.css";
import s from "@/components/portal/historias/historias.module.css";

type Props = { params: Promise<{ fecha: string }> };

const archivo = enCache((fecha: string) => cargarArchivo(fecha), "archivo-historias", 600);
const FECHA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { fecha } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return {};
  const sitio = await datosSitio();
  return metadatosPagina({
    titulo: `Historias del ${FECHA.format(new Date(`${fecha}T12:00:00Z`))}`,
    descripcion: "Las notas del día en historias.",
    ruta: `/historias/${fecha}`,
    medio: sitio.nombre,
  });
}

/** Archivo de las historias de un día (SPEC 10.2): las tarjetas caducan a las 24 h y quedan aquí. */
export default async function ArchivoHistorias({ params }: Props) {
  const { fecha } = await params;
  const tarjetas = await archivo(fecha);
  if (!tarjetas) notFound();
  return (
    <div className={l.listado}>
      <header className={l.cabecera}>
        <span className={l.antetitulo}>Historias</span>
        <h1>{FECHA.format(new Date(`${fecha}T12:00:00Z`))}</h1>
      </header>
      {tarjetas.length ? (
        <ul className={s.archivo}>
          {tarjetas.map((t) => (
            <li key={t.id}>
              <a href={t.ruta}>
                {/* eslint-disable-next-line @next/next/no-img-element -- recorte 9:16 propio */}
                {t.imagen ? <img src={t.imagen.src} alt="" loading="lazy" /> : null}
                <span>{t.titular}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className={l.vacio}>Ese día no hubo historias.</p>
      )}
    </div>
  );
}
