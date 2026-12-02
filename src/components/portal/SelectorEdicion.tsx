"use client";

import { useEffect, useSyncExternalStore } from "react";
import s from "./portal.module.css";

/**
 * Selector de edición (lienzo v2, anotación 1): Ambas, Nacional o Tabasco. Se recuerda en el navegador y filtra
 * en la página lo marcado con data-cobertura, sin pedir otra página al servidor (así el portal se puede cachear).
 */

export type Edicion = "AMBAS" | "NACIONAL" | "TABASCO";
export const LLAVE_EDICION = "vertex-edicion";

const OPCIONES: Array<{ valor: Edicion; texto: string; clase?: string }> = [
  { valor: "AMBAS", texto: "Ambas" },
  { valor: "NACIONAL", texto: "● Nacional" },
  { valor: "TABASCO", texto: "◆ Tabasco", clase: s.opcionTabasco },
];

export function leerEdicion(): Edicion {
  try {
    const v = localStorage.getItem(LLAVE_EDICION);
    return v === "NACIONAL" || v === "TABASCO" ? v : "AMBAS";
  } catch {
    return "AMBAS";
  }
}

function suscribir(aviso: () => void) {
  window.addEventListener("vertex:edicion", aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener("vertex:edicion", aviso);
    window.removeEventListener("storage", aviso);
  };
}

function elegir(valor: Edicion) {
  try {
    localStorage.setItem(LLAVE_EDICION, valor);
  } catch {
    // Navegación privada sin almacenamiento: no se recuerda.
  }
  window.dispatchEvent(new CustomEvent("vertex:edicion", { detail: valor }));
}

/** La edición elegida, para otros componentes que filtran (Lo último, listas). */
export function useEdicion(): Edicion {
  return useSyncExternalStore(suscribir, leerEdicion, () => "AMBAS");
}

export function SelectorEdicion() {
  const edicion = useEdicion();

  useEffect(() => {
    document.documentElement.setAttribute("data-edicion", edicion);
  }, [edicion]);

  return (
    <div role="group" aria-label="Edición" className={s.selector}>
      {OPCIONES.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={edicion === o.valor}
          className={o.clase}
          onClick={() => elegir(o.valor)}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}
