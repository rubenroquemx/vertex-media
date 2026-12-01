"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import s from "./panel.module.css";

export interface GrupoMenu {
  titulo?: string;
  enlaces: Array<{ href: string; texto: string; icono: string }>;
}

/**
 * Menú lateral del panel, al estilo de WordPress: fijo a la izquierda en pantallas anchas y
 * desplegable con el botón "Menú" en el celular. Marca la página actual con aria-current.
 */
export function MenuLateral({
  grupos,
  accionPrincipal,
  pie,
}: {
  grupos: GrupoMenu[];
  accionPrincipal: ReactNode;
  pie: ReactNode;
}) {
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);

  const actual = (href: string) => (href === "/admin" ? ruta === "/admin" : ruta === href || ruta.startsWith(`${href}/`));

  return (
    <>
      <div className={s.barraMovil}>
        <Link href="/admin" className={s.marca}>
          Vertex <span>Panel</span>
        </Link>
        <button
          type="button"
          className={s.botonMenu}
          aria-expanded={abierto}
          aria-controls="menu-panel"
          onClick={() => setAbierto((a) => !a)}
        >
          {abierto ? "Cerrar menú" : "Menú"}
        </button>
      </div>
      <aside id="menu-panel" className={s.lateral} data-abierto={abierto}>
        <Link href="/admin" className={`${s.marca} ${s.marcaLateral}`}>
          Vertex <span>Panel</span>
        </Link>
        <div className={s.accionPrincipal}>{accionPrincipal}</div>
        <nav aria-label="Panel">
          {grupos.map((g, i) => (
            <div key={g.titulo ?? i} className={s.grupo}>
              {g.titulo ? <p className={s.grupoTitulo}>{g.titulo}</p> : null}
              <ul>
                {g.enlaces.map((e) => (
                  <li key={e.href}>
                    <Link href={e.href} aria-current={actual(e.href) ? "page" : undefined} onClick={() => setAbierto(false)}>
                      <span className={s.icono} aria-hidden="true">
                        {e.icono}
                      </span>
                      {e.texto}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className={s.pieLateral}>{pie}</div>
      </aside>
    </>
  );
}
