"use client";

import { useId } from "react";
import { estilos } from "@/components/admin/ui";
import { MIN_FUENTES_ENFOQUE } from "@/lib/notas/lectura";
import type { FuenteEditor } from "./tipos";
import s from "./editor.module.css";

/**
 * Fuentes al pie de la nota y, para "Cómo lo cuentan los medios" (10.4), el enfoque de cada una hacia el actor
 * principal. En la Fase 2 lo clasifica el editor; la barra aparece con 3 fuentes clasificadas o más.
 */
export function EditorFuentes({
  fuentes,
  alCambiar,
  deshabilitado,
}: {
  fuentes: FuenteEditor[];
  alCambiar: (f: FuenteEditor[]) => void;
  deshabilitado?: boolean;
}) {
  const base = useId();
  const clasificadas = fuentes.filter((f) => f.enfoque).length;
  const cambiar = (i: number, k: keyof FuenteEditor, v: string | null) =>
    alCambiar(fuentes.map((f, j) => (j === i ? { ...f, [k]: v } : f)));
  return (
    <section className={s.fuentesEditor} aria-labelledby={`${base}-titulo`}>
      <h2 id={`${base}-titulo`}>Fuentes</h2>
      <p className={s.ayudaSeccion}>
        Se muestran al pie de la nota con enlace a cada medio. Si clasificas el enfoque de {MIN_FUENTES_ENFOQUE} o más, aparece
        &quot;Cómo lo cuentan los medios&quot; en La lectura de Vertex ({clasificadas} clasificadas).
      </p>
      {fuentes.map((f, i) => (
        <fieldset key={f.id ?? `n${i}`} className={s.fuenteEditor}>
          <legend>Fuente {i + 1}</legend>
          <div className={s.camposFila}>
            <div className={s.campoBloque}>
              <label htmlFor={`${base}-medio-${i}`}>Medio</label>
              <input
                id={`${base}-medio-${i}`}
                className={estilos.entrada}
                value={f.medio}
                maxLength={120}
                readOnly={deshabilitado}
                onChange={(e) => cambiar(i, "medio", e.target.value)}
              />
            </div>
            <div className={s.campoBloque}>
              <label htmlFor={`${base}-url-${i}`}>Dirección (URL)</label>
              <input
                id={`${base}-url-${i}`}
                type="url"
                className={estilos.entrada}
                value={f.url}
                maxLength={2000}
                readOnly={deshabilitado}
                placeholder="https://"
                onChange={(e) => cambiar(i, "url", e.target.value)}
              />
            </div>
          </div>
          <div className={s.campoBloque}>
            <label htmlFor={`${base}-dato-${i}`}>Qué dato aporta (opcional)</label>
            <input
              id={`${base}-dato-${i}`}
              className={estilos.entrada}
              value={f.queDatoAporta}
              maxLength={300}
              readOnly={deshabilitado}
              onChange={(e) => cambiar(i, "queDatoAporta", e.target.value)}
            />
          </div>
          <div className={s.camposFila}>
            <div className={s.campoBloque}>
              <label htmlFor={`${base}-enfoque-${i}`}>Enfoque hacia el actor principal</label>
              <select
                id={`${base}-enfoque-${i}`}
                className={estilos.entrada}
                value={f.enfoque ?? ""}
                disabled={deshabilitado}
                onChange={(e) => cambiar(i, "enfoque", e.target.value || null)}
              >
                <option value="">Sin clasificar</option>
                <option value="FAVORABLE">Favorable</option>
                <option value="NEUTRAL">Neutral</option>
                <option value="CRITICO">Crítico</option>
              </select>
            </div>
            {f.enfoque ? (
              <div className={s.campoBloque}>
                <label htmlFor={`${base}-just-${i}`}>Por qué (una línea)</label>
                <input
                  id={`${base}-just-${i}`}
                  className={estilos.entrada}
                  value={f.justificacion}
                  maxLength={200}
                  readOnly={deshabilitado}
                  onChange={(e) => cambiar(i, "justificacion", e.target.value)}
                />
              </div>
            ) : null}
          </div>
          {!deshabilitado ? (
            <button type="button" className={estilos.botonTexto} onClick={() => alCambiar(fuentes.filter((_, j) => j !== i))}>
              Quitar fuente {i + 1}
            </button>
          ) : null}
        </fieldset>
      ))}
      {!deshabilitado && fuentes.length < 30 ? (
        <button
          type="button"
          className={estilos.botonTexto}
          onClick={() => alCambiar([...fuentes, { url: "", medio: "", queDatoAporta: "", enfoque: null, justificacion: "" }])}
        >
          + Agregar fuente
        </button>
      ) : null}
    </section>
  );
}
