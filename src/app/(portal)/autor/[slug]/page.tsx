import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Imagen } from "@/components/portal/Imagen";
import { Listado } from "@/components/portal/Listado";
import { autorPorSlug, notasDe, paginaValida } from "@/server/portal/listados";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";
import { JsonLd } from "@/components/JsonLd";
import { migas, persona } from "@/lib/seo/jsonld";
import { env } from "@/server/env";
import s from "@/components/portal/listado.module.css";

const SLUG = /^[a-z0-9-]{1,120}$/;
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ pagina?: string }>;
};

const REDES: Record<string, string> = {
  x: "X",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = SLUG.test(slug) ? await autorPorSlug(slug) : null;
  if (!a) return {};
  const sitio = await datosSitio();
  return metadatosPagina({
    titulo: a.nombre,
    descripcion:
      a.bio ??
      `${a.nombre}${a.cargo ? `, ${a.cargo}` : ""} en ${sitio.nombre}.`,
    ruta: `/autor/${a.slug}`,
    medio: sitio.nombre,
  });
}

/** Autor (SPEC 10 y 14.1): foto, cargo, bio, redes y sus notas. */
export default async function Autor({ params, searchParams }: Props) {
  const { slug } = await params;
  if (!SLUG.test(slug)) notFound();
  const a = await autorPorSlug(slug);
  if (!a) notFound();
  const pagina = await notasDe(
    { autor: a.slug },
    paginaValida((await searchParams).pagina),
  );
  const sitioUrl = env().SITE_URL;
  return (
    <>
      <JsonLd
        datos={[
          persona(sitioUrl, {
            nombre: a.nombre,
            ruta: `/autor/${a.slug}`,
            cargo: a.cargo,
            descripcion: a.bio,
            foto: a.foto?.src ?? null,
            redes: a.redes.map((r) => r.url),
          }),
          migas(sitioUrl, [
            { nombre: "Inicio", ruta: "/" },
            { nombre: "Equipo", ruta: "/equipo" },
            { nombre: a.nombre, ruta: `/autor/${a.slug}` },
          ]),
        ]}
      />
      <Listado
        titulo={a.nombre}
        antetitulo={<Link href="/equipo">Equipo</Link>}
        descripcion={
          <div className={s.ficha}>
            {a.foto ? (
              <Imagen
                img={{ ...a.foto, alt: `Foto de ${a.nombre}` }}
                tamanos="96px"
                className={s.fotoFicha}
              />
            ) : null}
            <div>
              {a.cargo ? <p className={s.cargo}>{a.cargo}</p> : null}
              {a.bio ? <p>{a.bio}</p> : null}
              {a.redes.length ? (
                <ul className={s.redes}>
                  {a.redes.map((r) => (
                    <li key={r.red}>
                      <a href={r.url} rel="noopener me">
                        {REDES[r.red] ?? r.red}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        }
        pagina={pagina}
        ruta={`/autor/${a.slug}`}
        vacio={`${a.nombre} todavía no tiene notas publicadas.`}
      />
    </>
  );
}
