import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { Pagina } from "@/server/portal/listados";
import { TarjetaNota } from "./TarjetaNota";
import { EspacioPublicidad } from "./publicidad/EspacioPublicidad";
import type { AnuncioPublico } from "@/server/portal/anuncios";
import s from "./listado.module.css";

/**
 * Listado de notas (coberturas, municipios, secciones, temas, autores y búsqueda): en la primera página, la más
 * reciente va destacada; después, la lista cronológica paginada con enlaces normales (12.3).
 */
export function Listado({
  titulo,
  antetitulo,
  descripcion,
  cabecera,
  lateral,
  pagina,
  ruta,
  consulta,
  vacio = "Todavía no hay notas publicadas aquí.",
  publicidad,
}: {
  titulo: string;
  antetitulo?: ReactNode;
  descripcion?: ReactNode;
  cabecera?: ReactNode;
  lateral?: ReactNode;
  pagina: Pagina;
  ruta: string;
  /** Otros parámetros que la paginación conserva (por ejemplo, la búsqueda). */
  consulta?: Record<string, string>;
  vacio?: string;
  /** Espacio "seccion-lista" cada 8 notas (10.6). */
  publicidad?: { anuncios: AnuncioPublico[]; adsense?: string; cobertura?: "NACIONAL" | "TABASCO" | null; seccion?: string | null };
}) {
  const [primera, ...resto] = pagina.notas;
  const destacar = pagina.pagina === 1 && primera;
  return (
    <div className={s.listado}>
      <header className={s.cabecera}>
        {antetitulo ? <div className={s.antetitulo}>{antetitulo}</div> : null}
        <h1>{titulo}</h1>
        {descripcion ? <div className={s.descripcion}>{descripcion}</div> : null}
        {cabecera}
      </header>
      <div className={lateral ? s.conLateral : undefined}>
        <div>
          {pagina.notas.length === 0 ? <p className={s.vacio}>{vacio}</p> : null}
          {destacar ? (
            <div className={s.destacada}>
              <TarjetaNota n={primera} variante="destacada" nivel={2} principal />
            </div>
          ) : null}
          {(destacar ? resto : pagina.notas).length ? (
            <div className={s.rejilla}>
              {(destacar ? resto : pagina.notas).map((n, i) => (
                <Fragment key={n.id}>
                  <TarjetaNota n={n} variante="normal" nivel={2} />
                  {publicidad && (i + 1) % 8 === 0 ? (
                    <div className={s.filaCompleta}>
                      <EspacioPublicidad
                        anuncios={publicidad.anuncios}
                        espacio="seccion-lista"
                        adsense={publicidad.adsense}
                        contexto={{ cobertura: publicidad.cobertura, seccion: publicidad.seccion }}
                      />
                    </div>
                  ) : null}
                </Fragment>
              ))}
            </div>
          ) : null}
          <Paginacion pagina={pagina.pagina} paginas={pagina.paginas} ruta={ruta} consulta={consulta} />
        </div>
        {lateral ? <aside className={s.lateral}>{lateral}</aside> : null}
      </div>
    </div>
  );
}

export function Paginacion({
  pagina,
  paginas,
  ruta,
  consulta = {},
}: {
  pagina: number;
  paginas: number;
  ruta: string;
  consulta?: Record<string, string>;
}) {
  if (paginas <= 1) return null;
  const enlace = (p: number) => {
    const q = new URLSearchParams(consulta);
    if (p > 1) q.set("pagina", String(p));
    const t = q.toString();
    return t ? `${ruta}?${t}` : ruta;
  };
  const cerca = [...new Set([1, pagina - 1, pagina, pagina + 1, paginas])].filter((p) => p >= 1 && p <= paginas).sort((a, b) => a - b);
  return (
    <nav className={s.paginacion} aria-label="Páginas">
      {pagina > 1 ? (
        <Link href={enlace(pagina - 1)} rel="prev">
          ← Más recientes
        </Link>
      ) : null}
      <ol>
        {cerca.map((p, i) => (
          <li key={p}>
            {i > 0 && p - cerca[i - 1]! > 1 ? <span aria-hidden="true">…</span> : null}
            {p === pagina ? (
              <span aria-current="page">{p}</span>
            ) : (
              <Link href={enlace(p)} aria-label={`Página ${p}`}>
                {p}
              </Link>
            )}
          </li>
        ))}
      </ol>
      {pagina < paginas ? (
        <Link href={enlace(pagina + 1)} rel="next">
          Anteriores →
        </Link>
      ) : null}
    </nav>
  );
}
