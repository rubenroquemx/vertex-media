"use client";

import { useEffect, useId, useRef, useState } from "react";
import { eventoVista } from "./evento";
import { ESCALAS, escribir, LLAVE_LETRA, LLAVE_LIMPIO, nivelLetra, usePreferencia } from "./preferencias";
import s from "./cliente.module.css";

/**
 * Cabecera compacta fija de la nota (SPEC 10): aparece al bajar, con barra de progreso, el titular abreviado y
 * los ajustes de lectura (tamaño de letra y modo limpio). También registra la vista para "Lo más leído".
 */
export function BarraLectura({
  id,
  titular,
  cobertura,
  temaPrincipal,
}: {
  id: string | null;
  titular: string;
  cobertura: "NACIONAL" | "TABASCO" | null;
  temaPrincipal: { nombre: string; slug: string } | null;
}) {
  const [visible, setVisible] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const progreso = useRef<HTMLSpanElement>(null);
  const idAjustes = useId();
  const letra = nivelLetra(usePreferencia(LLAVE_LETRA));
  const limpio = usePreferencia(LLAVE_LIMPIO) === "1";

  useEffect(() => {
    if (id) eventoVista(id);
  }, [id]);

  useEffect(() => {
    document.documentElement.style.setProperty("--escala-lectura", String(ESCALAS[letra]));
    document.documentElement.toggleAttribute("data-limpio", limpio);
  }, [letra, limpio]);

  useEffect(() => {
    const articulo = document.querySelector<HTMLElement>("[data-nota]");
    let pendiente = false;
    const medir = () => {
      pendiente = false;
      if (!articulo) return;
      const r = articulo.getBoundingClientRect();
      const avance = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
      if (progreso.current) progreso.current.style.transform = `scaleX(${avance})`;
      setVisible(r.top < -240);
    };
    const alMover = () => {
      if (!pendiente) {
        pendiente = true;
        requestAnimationFrame(medir);
      }
    };
    medir();
    window.addEventListener("scroll", alMover, { passive: true });
    window.addEventListener("resize", alMover);
    return () => {
      window.removeEventListener("scroll", alMover);
      window.removeEventListener("resize", alMover);
    };
  }, []);

  return (
    <>
      <div className={s.barraLectura} data-visible={visible || abierto}>
        <div className={s.barraContenido}>
          {cobertura ? (
            <span className={cobertura === "TABASCO" ? s.coberturaTab : s.coberturaNac}>
              {cobertura === "TABASCO" ? "◆ Tabasco" : "● Nacional"}
            </span>
          ) : null}
          <span className={s.titularBarra} aria-hidden="true">
            {titular}
          </span>
          {temaPrincipal ? (
            <a className={s.seguirBarra} href={`/tema/${temaPrincipal.slug}`}>
              Seguir tema
            </a>
          ) : null}
          <button
            type="button"
            className={s.botonAjustes}
            aria-expanded={abierto}
            aria-controls={idAjustes}
            onClick={() => setAbierto((v) => !v)}
          >
            <span aria-hidden="true">Aa</span>
            <span className="sr-only">Ajustes de lectura</span>
          </button>
        </div>
        <span className={s.pistaProgreso} aria-hidden="true">
          <span ref={progreso} className={s.progreso} />
        </span>
        <div id={idAjustes} className={s.ajustes} hidden={!abierto} role="group" aria-label="Ajustes de lectura">
          <span className={s.ajustesTitulo}>Tamaño de letra</span>
          <div className={s.fila}>
            <button
              type="button"
              disabled={letra === 0}
              onClick={() => escribir(LLAVE_LETRA, String(letra - 1))}
              aria-label="Letra más pequeña"
            >
              A−
            </button>
            <span aria-live="polite">{Math.round(ESCALAS[letra]! * 100)}%</span>
            <button
              type="button"
              disabled={letra === ESCALAS.length - 1}
              onClick={() => escribir(LLAVE_LETRA, String(letra + 1))}
              aria-label="Letra más grande"
            >
              A+
            </button>
          </div>
          <label className={s.casilla}>
            <input type="checkbox" checked={limpio} onChange={(e) => escribir(LLAVE_LIMPIO, e.target.checked ? "1" : null)} />
            Modo de lectura limpio (solo el texto)
          </label>
        </div>
      </div>
    </>
  );
}
