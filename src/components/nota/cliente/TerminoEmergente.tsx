"use client";

import { useEffect, useId, useRef, useState } from "react";
import { eventoClic } from "./evento";
import s from "./cliente.module.css";

/**
 * Glosario emergente y fichas de personas (SPEC 10 y 10.1): la palabra subrayada abre una explicación sin salir
 * de la nota. Esc o un clic fuera la cierran.
 */
export function TerminoEmergente({
  texto,
  tipo,
  titulo,
  subtitulo,
  descripcion,
  enlace,
  textoEnlace,
  nota,
}: {
  texto: string;
  tipo: "glosario" | "ficha";
  titulo: string;
  subtitulo?: string | null;
  descripcion: string | null;
  enlace: string | null;
  textoEnlace: string;
  nota: string | null;
}) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const caja = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("keydown", tecla);
    document.addEventListener("mousedown", fuera);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("mousedown", fuera);
    };
  }, [abierto]);

  return (
    <span ref={caja} className={s.termino}>
      <button
        type="button"
        className={tipo === "ficha" ? s.terminoFicha : s.terminoGlosario}
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => {
          setAbierto((v) => !v);
          if (!abierto) eventoClic(tipo === "ficha" ? "ficha" : "glosario", nota);
        }}
      >
        {texto}
      </button>
      <span id={id} role="note" className={s.emergente} hidden={!abierto}>
        <span className={s.emergenteTipo}>{tipo === "ficha" ? "Quién es" : "Glosario"}</span>
        <strong>{titulo}</strong>
        {subtitulo ? <span className={s.emergenteSub}>{subtitulo}</span> : null}
        {descripcion ? <span>{descripcion}</span> : null}
        {enlace ? <a href={enlace}>{textoEnlace} →</a> : null}
      </span>
    </span>
  );
}
