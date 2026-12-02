"use client";

import { useState } from "react";
import { BarraSimple } from "../Barras";
import { eventoClic } from "./evento";
import s from "./cliente.module.css";

/** "¿Te fue útil?" (10.1): al responder "No", un campo opcional de qué faltó. */
export function TeFueUtil({ nota }: { nota: string }) {
  const [estado, setEstado] = useState<"pregunta" | "no" | "gracias" | "error">("pregunta");
  const [comentario, setComentario] = useState("");

  async function enviar(util: boolean, texto = "") {
    eventoClic("util", nota);
    const r = await fetch("/api/nota/util", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nota, util, comentario: texto }),
    }).catch(() => null);
    setEstado(r?.ok ? "gracias" : "error");
  }

  return (
    <section className={s.util} aria-labelledby="util-titulo">
      <h2 id="util-titulo">¿Te fue útil esta nota?</h2>
      {estado === "pregunta" ? (
        <div className={s.fila}>
          <button type="button" onClick={() => void enviar(true)}>
            Sí
          </button>
          <button type="button" onClick={() => setEstado("no")}>
            No
          </button>
        </div>
      ) : null}
      {estado === "no" ? (
        <form
          className={s.formUtil}
          onSubmit={(e) => {
            e.preventDefault();
            void enviar(false, comentario);
          }}
        >
          <label htmlFor="util-comentario">¿Qué le faltó? (opcional)</label>
          <textarea id="util-comentario" maxLength={500} value={comentario} onChange={(e) => setComentario(e.target.value)} />
          <button type="submit">Enviar</button>
        </form>
      ) : null}
      <p aria-live="polite" className={s.respuesta}>
        {estado === "gracias" ? "Gracias. Tu respuesta nos ayuda a mejorar." : estado === "error" ? "No se pudo enviar. Intenta más tarde." : ""}
      </p>
    </section>
  );
}

interface Resultados {
  opciones: Array<{ texto: string; votos: number }>;
  total: number;
}

/** Pregunta rápida (10.1): se ven los resultados al votar. Siempre con la leyenda de sondeo no representativo. */
export function PreguntaRapida({ id, pregunta, opciones, nota }: { id: string; pregunta: string; opciones: string[]; nota: string }) {
  const [resultados, setResultados] = useState<Resultados | null>(null);
  const [error, setError] = useState(false);

  async function votar(opcion: number) {
    eventoClic("pregunta", nota);
    const r = await fetch("/api/nota/pregunta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pregunta: id, opcion }),
    }).catch(() => null);
    const datos = (await r?.json().catch(() => null)) as { ok: boolean; resultados?: Resultados } | null;
    if (datos?.ok && datos.resultados) setResultados(datos.resultados);
    else setError(true);
  }

  return (
    <section className={s.pregunta} aria-labelledby={`pregunta-${id}`}>
      <span className={s.preguntaTipo}>Pregunta rápida</span>
      <h2 id={`pregunta-${id}`}>{pregunta}</h2>
      {resultados ? (
        <ul className={s.resultados}>
          {resultados.opciones.map((o, i) => {
            const pct = resultados.total ? Math.round((o.votos / resultados.total) * 100) : 0;
            return (
              <li key={i}>
                <span>
                  {o.texto} · <strong>{pct}%</strong>
                </span>
                <BarraSimple className={s.pistaResultado} claseRelleno={s.rellenoResultado} porcentaje={pct} />
              </li>
            );
          })}
          <li className={s.totalVotos}>{resultados.total === 1 ? "1 voto" : `${resultados.total} votos`}</li>
        </ul>
      ) : (
        <div className={s.opciones}>
          {opciones.map((o, i) => (
            <button key={i} type="button" onClick={() => void votar(i)}>
              {o}
            </button>
          ))}
        </div>
      )}
      {error ? <p role="alert">No se pudo registrar tu voto.</p> : null}
      <p className={s.leyenda}>Sondeo no representativo; no es una encuesta.</p>
    </section>
  );
}
