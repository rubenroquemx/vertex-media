"use client";

import { useEffect, useId, useRef, useState } from "react";
import s from "./listado.module.css";

interface Sugerencia {
  texto: string;
  ruta: string;
  tipo: string;
}

/**
 * Búsqueda con autocompletado (SPEC 10): combobox accesible (flechas, Enter y Esc). Sin JavaScript sigue
 * funcionando como formulario normal.
 */
export function CampoBusqueda({ inicial }: { inicial: string }) {
  const [q, setQ] = useState(inicial);
  const [lista, setLista] = useState<Sugerencia[]>([]);
  const [activa, setActiva] = useState(-1);
  const [abierta, setAbierta] = useState(false);
  const id = useId();
  const ultima = useRef("");

  useEffect(() => {
    const texto = q.trim();
    if (texto.length < 2 || texto === ultima.current) return;
    const t = setTimeout(async () => {
      ultima.current = texto;
      const r = await fetch(`/api/buscar/sugerencias?q=${encodeURIComponent(texto)}`).catch(() => null);
      const datos = (await r?.json().catch(() => [])) as Sugerencia[];
      setLista(Array.isArray(datos) ? datos.slice(0, 8) : []);
      setActiva(-1);
      setAbierta(true);
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  const visible = abierta && lista.length > 0 && q.trim().length >= 2;

  return (
    <form action="/buscar" method="get" role="search" className={s.formBusqueda} onSubmit={() => setAbierta(false)}>
      <label htmlFor={`${id}-q`} className="sr-only">
        Buscar en el portal
      </label>
      <input
        id={`${id}-q`}
        type="search"
        name="q"
        value={q}
        maxLength={120}
        autoComplete="off"
        placeholder="Busca un político, tema o municipio"
        role="combobox"
        aria-expanded={visible}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={visible && activa >= 0 ? `${id}-op-${activa}` : undefined}
        onChange={(e) => {
          setQ(e.target.value);
          setAbierta(true);
        }}
        onBlur={() => setTimeout(() => setAbierta(false), 150)}
        onKeyDown={(e) => {
          if (!visible) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiva((a) => (a + 1) % lista.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiva((a) => (a <= 0 ? lista.length - 1 : a - 1));
          } else if (e.key === "Escape") {
            setAbierta(false);
          } else if (e.key === "Enter" && activa >= 0) {
            e.preventDefault();
            window.location.assign(lista[activa]!.ruta);
          }
        }}
      />
      <button type="submit">Buscar</button>
      {visible ? (
        <ul id={`${id}-lista`} role="listbox" aria-label="Sugerencias" className={s.sugerencias}>
          {lista.map((x, i) => (
            <li key={x.ruta} role="option" id={`${id}-op-${i}`} aria-selected={i === activa}>
              <a href={x.ruta} data-activa={i === activa} tabIndex={-1}>
                <span>{x.texto}</span>
                <small>{x.tipo}</small>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
