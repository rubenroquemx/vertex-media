"use client";

import { useId, useState } from "react";
import { estilos } from "@/components/admin/ui";
import s from "./editor.module.css";

export interface EtiquetaOpcion {
  id: string;
  nombre: string;
  tipo: string;
}

const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/**
 * Etiquetas de la nota: escribe para buscar, elige con un clic o con Enter, y crea la que falte
 * (EDITOR y ADMIN). Las elegidas se muestran arriba y se quitan con su botón ×.
 */
export function SelectorEtiquetas({
  etiquetas,
  seleccionadas,
  alCambiar,
  puedeCrear,
  crear,
  deshabilitado,
}: {
  etiquetas: EtiquetaOpcion[];
  seleccionadas: string[];
  alCambiar: (ids: string[]) => void;
  puedeCrear: boolean;
  crear: (nombre: string) => Promise<EtiquetaOpcion | { error: string }>;
  deshabilitado: boolean;
}) {
  const [texto, setTexto] = useState("");
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idEntrada = useId();
  const idAyuda = useId();

  const temas = etiquetas.filter((t) => t.tipo !== "MUNICIPIO");
  const elegidas = seleccionadas.map((id) => temas.find((t) => t.id === id)).filter((t): t is EtiquetaOpcion => Boolean(t));
  const buscado = normalizar(texto);
  const sugerencias = temas
    .filter((t) => !seleccionadas.includes(t.id) && (!buscado || normalizar(t.nombre).includes(buscado)))
    .slice(0, 12);
  const exacta = temas.find((t) => normalizar(t.nombre) === buscado);
  const mostrarCrear = puedeCrear && buscado.length >= 2 && !exacta;

  function elegir(t: EtiquetaOpcion) {
    if (!seleccionadas.includes(t.id)) alCambiar([...seleccionadas, t.id]);
    setTexto("");
    setError(null);
  }

  async function crearNueva() {
    const nombre = texto.trim();
    if (nombre.length < 2 || creando) return;
    setCreando(true);
    setError(null);
    const r = await crear(nombre);
    setCreando(false);
    if ("error" in r) return setError(r.error);
    elegir(r);
  }

  function alTeclear(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (exacta) elegir(exacta);
    else if (mostrarCrear) void crearNueva();
    else if (sugerencias.length === 1) elegir(sugerencias[0]!);
  }

  return (
    <div className={s.selectorEtiquetas}>
      {elegidas.length > 0 ? (
        <ul className={s.chips} aria-label="Etiquetas elegidas">
          {elegidas.map((t) => (
            <li key={t.id}>
              <span>{t.nombre}</span>
              {!deshabilitado ? (
                <button
                  type="button"
                  aria-label={`Quitar etiqueta ${t.nombre}`}
                  onClick={() => alCambiar(seleccionadas.filter((x) => x !== t.id))}
                >
                  ×
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.dato}>Sin etiquetas todavía.</p>
      )}

      {!deshabilitado ? (
        <>
          <label className={estilos.etiqueta} htmlFor={idEntrada}>
            Agregar etiqueta
          </label>
          <input
            id={idEntrada}
            className={estilos.entrada}
            value={texto}
            autoComplete="off"
            aria-describedby={idAyuda}
            placeholder={puedeCrear ? "Escribe para buscar o crear" : "Escribe para buscar"}
            onChange={(e) => {
              setTexto(e.target.value);
              setError(null);
            }}
            onKeyDown={alTeclear}
          />
          <span className={estilos.ayuda} id={idAyuda}>
            {puedeCrear ? "Enter elige la que coincide o crea una nueva." : "Si falta un tema, pídeselo a un editor."}
          </span>
          {error ? (
            <p className={s.errorCampo} role="alert">
              {error}
            </p>
          ) : null}
          <div className={s.sugerencias} aria-label="Sugerencias" role="group">
            {mostrarCrear ? (
              <button type="button" className={s.sugerenciaCrear} onClick={() => void crearNueva()} disabled={creando}>
                {creando ? "Creando…" : `+ Crear etiqueta «${texto.trim()}»`}
              </button>
            ) : null}
            {sugerencias.map((t) => (
              <button type="button" key={t.id} className={s.sugerencia} onClick={() => elegir(t)}>
                {t.nombre}
              </button>
            ))}
            {!mostrarCrear && sugerencias.length === 0 && buscado ? <p className={s.dato}>No hay etiquetas que coincidan.</p> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
