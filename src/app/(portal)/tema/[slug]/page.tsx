import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatearFechaHora } from "@/lib/fechas";
import { Imagen } from "@/components/portal/Imagen";
import { anunciosVigentes } from "@/server/portal/anuncios";
import { env } from "@/server/env";
import { Listado } from "@/components/portal/Listado";
import { FormBoletin } from "@/components/portal/boletin/FormBoletin";
import { notasDe, paginaValida, temaPorSlug } from "@/server/portal/listados";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";
import s from "@/components/portal/listado.module.css";
import { JsonLd } from "@/components/JsonLd";
import { migas, persona, type Json } from "@/lib/seo/jsonld";

const SLUG = /^[a-z0-9-]{1,120}$/;
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ pagina?: string }>;
};

const TIPO = {
  TEMA: "Tema",
  PERSONA: "Quién es",
  INSTITUCION: "Institución",
  MUNICIPIO: "Municipio",
} as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const t = SLUG.test(slug) ? await temaPorSlug(slug) : null;
  if (!t) return {};
  const sitio = await datosSitio();
  return metadatosPagina({
    titulo: t.nombre,
    descripcion:
      t.descripcion ??
      `Todo lo que ha publicado ${sitio.nombre} sobre ${t.nombre}.`,
    ruta: `/tema/${t.slug}`,
    medio: sitio.nombre,
  });
}

/** Tema o persona (SPEC 10): todas las notas de la etiqueta, su descripción y su línea de tiempo. */
export default async function Tema({ params, searchParams }: Props) {
  const { slug } = await params;
  if (!SLUG.test(slug)) notFound();
  const t = await temaPorSlug(slug);
  if (!t) notFound();
  const n = paginaValida((await searchParams).pagina);
  const [pagina, primeras, anuncios] = await Promise.all([
    notasDe({ tema: t.slug }, n),
    n === 1 ? null : notasDe({ tema: t.slug }, 1),
    anunciosVigentes(),
  ]);
  const linea = [...(primeras ?? pagina).notas].slice(0, 12).reverse();
  const sitioUrl = env().SITE_URL;
  const ruta = `/tema/${t.slug}`;
  const datos: Json[] = [
    migas(sitioUrl, [
      { nombre: "Inicio", ruta: "/" },
      { nombre: "Quién es quién", ruta: "/tema" },
      { nombre: t.nombre, ruta },
    ]),
  ];
  // Fichas de personas (12.3: Person en autores y fichas).
  if (t.tipo === "PERSONA") {
    datos.unshift(
      persona(sitioUrl, {
        nombre: t.nombre,
        ruta,
        cargo: t.cargo,
        descripcion: t.descripcion,
        foto: t.foto?.src ?? null,
      }),
    );
  }
  return (
    <>
      <JsonLd datos={datos} />
      <Listado
        titulo={t.nombre}
        antetitulo={
          <>
            {TIPO[t.tipo]} · <Link href="/tema">Quién es quién</Link>
          </>
        }
        descripcion={
          <div className={s.ficha}>
            {t.foto ? (
              <Imagen img={t.foto} tamanos="96px" className={s.fotoFicha} />
            ) : null}
            <div>
              {t.cargo ? <p className={s.cargo}>{t.cargo}</p> : null}
              {t.descripcion ? <p>{t.descripcion}</p> : null}
              <p>
                {pagina.total}{" "}
                {pagina.total === 1 ? "nota publicada" : "notas publicadas"}
              </p>
            </div>
          </div>
        }
        cabecera={
          <FormBoletin
            variante="claro"
            tema={{ slug: t.slug, nombre: t.nombre }}
          />
        }
        lateral={
          linea.length > 1 ? (
            <section>
              <h2>Línea de tiempo</h2>
              <ol className={s.lineaTiempo}>
                {linea.map((x) => (
                  <li key={x.id}>
                    {x.publicadaEn ? (
                      <time dateTime={x.publicadaEn}>
                        {
                          formatearFechaHora(new Date(x.publicadaEn)).split(
                            ",",
                          )[0]
                        }
                      </time>
                    ) : null}
                    <a href={x.ruta}>{x.titular}</a>
                  </li>
                ))}
              </ol>
            </section>
          ) : null
        }
        pagina={pagina}
        ruta={`/tema/${t.slug}`}
        publicidad={{ anuncios, adsense: env().ADSENSE_CLIENTE }}
        vacio={`Todavía no hay notas sobre ${t.nombre}.`}
      />
    </>
  );
}
