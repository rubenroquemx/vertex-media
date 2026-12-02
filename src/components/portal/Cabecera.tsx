import Link from "next/link";
import { formatearDia } from "@/lib/fechas";
import type { DatosSitio } from "@/server/portal/sitio";
import { MenuSecciones } from "./MenuSecciones";
import { SelectorEdicion } from "./SelectorEdicion";
import s from "./portal.module.css";

/**
 * Cabecera del portal (lienzo v2): fecha y selector de edición, menú, logo y búsqueda, y la barra de secciones.
 * Sin "Iniciar sesión" ni "Activar alertas": no hay cuentas de lector en la v1 (PLAN-FASE-2 1.2).
 */
export function Cabecera({ sitio }: { sitio: DatosSitio }) {
  const hoy = formatearDia(new Date());
  return (
    <header className={s.cabecera}>
      <div className={s.franja}>
        <span>
          {hoy.charAt(0).toUpperCase() + hoy.slice(1)} · Villahermosa, Tab.
        </span>
        <SelectorEdicion />
      </div>
      <div className={s.filaLogo}>
        <MenuSecciones secciones={sitio.secciones} municipios={sitio.municipios} paginas={sitio.paginas} />
        <Link href="/" className={s.logo}>
          {sitio.nombre}
        </Link>
        <form action="/buscar" method="get" role="search" className={s.buscar}>
          <label className={s.campoBuscar}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-5-5" />
            </svg>
            <span className="sr-only">Buscar en el portal</span>
            <input type="search" name="q" placeholder="Busca un político, tema o municipio" maxLength={120} />
          </label>
          <button type="submit">Buscar</button>
        </form>
      </div>
      <nav aria-label="Secciones" className={s.barraSecciones}>
        <ul>
          <li>
            <Link href="/nacional">● Nacional</Link>
          </li>
          <li>
            <Link href="/tabasco" className={s.tabasco}>
              ◆ Tabasco
            </Link>
          </li>
          {sitio.secciones.map((x) => (
            <li key={x.slug}>
              <Link href={`/${x.slug}`}>{x.nombre}</Link>
            </li>
          ))}
          <li className={s.municipiosNav}>
            <details>
              <summary>Municipios</summary>
              <ul>
                {sitio.municipios.map((m) => (
                  <li key={m.slug}>
                    <Link href={`/tabasco/${m.slug}`}>{m.nombre}</Link>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        </ul>
      </nav>
    </header>
  );
}
