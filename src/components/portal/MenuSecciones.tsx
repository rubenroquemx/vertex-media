"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { EnlaceMenu } from "@/server/portal/sitio";
import { ENLACES_PIE, SIEMPRE } from "./enlaces";
import s from "./portal.module.css";

/** Botón "☰ Secciones": abre el menú completo (coberturas, secciones, municipios y el medio). Esc lo cierra. */
export function MenuSecciones({
  secciones,
  municipios,
  paginas,
}: {
  secciones: EnlaceMenu[];
  municipios: EnlaceMenu[];
  paginas: string[];
}) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    panel.current?.querySelector<HTMLElement>("a")?.focus();
    function tecla(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAbierto(false);
        boton.current?.focus();
      }
    }
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [abierto]);

  const cerrar = () => setAbierto(false);

  return (
    <div className={s.menuContenedor}>
      <button
        ref={boton}
        type="button"
        className={s.botonMenu}
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => setAbierto((v) => !v)}
      >
        <span aria-hidden="true">{abierto ? "✕" : "☰"}</span> Secciones
      </button>
      <div ref={panel} id={id} className={s.menuPanel} hidden={!abierto}>
        <nav aria-label="Menú completo" className={s.menuColumnas}>
          <div>
            <h2>Cobertura</h2>
            <ul>
              <li>
                <Link href="/nacional" onClick={cerrar}>
                  ● Nacional
                </Link>
              </li>
              <li>
                <Link href="/tabasco" onClick={cerrar} className={s.tabasco}>
                  ◆ Tabasco
                </Link>
              </li>
            </ul>
            <h2>Secciones</h2>
            <ul>
              {secciones.map((x) => (
                <li key={x.slug}>
                  <Link href={`/${x.slug}`} onClick={cerrar}>
                    {x.nombre}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2>Municipios de Tabasco</h2>
            <ul className={s.listaMunicipios}>
              {municipios.map((m) => (
                <li key={m.slug}>
                  <Link href={`/tabasco/${m.slug}`} onClick={cerrar}>
                    {m.nombre}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2>El medio</h2>
            <ul>
              {ENLACES_PIE.flatMap((g) => g.enlaces)
                .filter(
                  (e) =>
                    SIEMPRE.has(e.href) || paginas.includes(e.href.slice(1)),
                )
                .map((e) => (
                  <li key={e.href}>
                    <Link href={e.href} onClick={cerrar}>
                      {e.texto}
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        </nav>
      </div>
    </div>
  );
}
