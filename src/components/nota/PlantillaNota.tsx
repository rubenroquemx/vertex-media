import type { NodoTipTap } from "@/lib/notas/documento";
import { formatearFechaHora } from "@/lib/fechas";
import { CuerpoNota } from "./CuerpoNota";
import s from "./nota.module.css";

/** Plantilla mínima de nota (Fase 1, DECISIONES D9). La plantilla del lienzo v2 llega en la Fase 2. */

export interface DatosPlantilla {
  titular: string;
  bajada: string | null;
  quePaso: string | null;
  porQueImporta: string | null;
  queSigue: string | null;
  cuerpo: NodoTipTap;
  cobertura: "NACIONAL" | "TABASCO" | null;
  tipo: string | null;
  seccion: string | null;
  autor: string;
  editor: string | null;
  publicadaEn: Date | null;
  actualizadaEn: Date | null;
  tiempoLectura: number;
  iaUsada: boolean;
  imagen: { src: string | null; alt: string; credito: string; pie: string | null } | null;
  correcciones: Array<{ fecha: Date; texto: string }>;
}

const TIPOS: Record<string, string> = {
  INFORMACION: "Información",
  ANALISIS: "Análisis",
  OPINION: "Opinión",
  VERIFICACION: "Verificación",
};

export function PlantillaNota({ n }: { n: DatosPlantilla }) {
  return (
    <article className={s.nota}>
      <div className={s.etiquetas}>
        {n.cobertura ? <span>{n.cobertura === "TABASCO" ? "◆ Tabasco" : "● Nacional"}</span> : null}
        {n.tipo ? <span>{TIPOS[n.tipo]}</span> : null}
        {n.seccion ? <span>{n.seccion}</span> : null}
      </div>
      <h1 className={s.titular}>{n.titular}</h1>
      {n.bajada ? <p className={s.bajada}>{n.bajada}</p> : null}
      <p className={s.meta}>
        Por {n.autor}
        {n.publicadaEn ? (
          <>
            {" · "}
            <time dateTime={n.publicadaEn.toISOString()}>{formatearFechaHora(n.publicadaEn)}</time>
          </>
        ) : null}
        {n.actualizadaEn ? (
          <>
            {" · Actualizada: "}
            <time dateTime={n.actualizadaEn.toISOString()}>{formatearFechaHora(n.actualizadaEn)}</time>
          </>
        ) : null}
        {" · "}
        {n.tiempoLectura} min de lectura
      </p>

      {n.imagen?.src ? (
        <figure className={s.principal}>
          {/* eslint-disable-next-line @next/next/no-img-element -- variante propia; la principal no se carga en diferido */}
          <img src={n.imagen.src} alt={n.imagen.alt} fetchPriority="high" />
          <figcaption>
            {n.imagen.pie} <span className={s.credito}>{n.imagen.credito}</span>
          </figcaption>
        </figure>
      ) : null}

      {n.quePaso || n.porQueImporta || n.queSigue ? (
        <section className={s.claves} aria-label="Lo esencial">
          {n.quePaso ? (
            <div>
              <h2>Qué pasó</h2>
              <p>{n.quePaso}</p>
            </div>
          ) : null}
          {n.porQueImporta ? (
            <div>
              <h2>Por qué te importa</h2>
              <p>{n.porQueImporta}</p>
            </div>
          ) : null}
          {n.queSigue ? (
            <div>
              <h2>Qué sigue</h2>
              <p>{n.queSigue}</p>
            </div>
          ) : null}
        </section>
      ) : null}

      <CuerpoNota doc={n.cuerpo} />

      {n.correcciones.length > 0 ? (
        <details className={s.correcciones}>
          <summary>Ver cambios ({n.correcciones.length})</summary>
          <ul>
            {n.correcciones.map((c, i) => (
              <li key={i}>
                <time dateTime={c.fecha.toISOString()}>{formatearFechaHora(c.fecha)}</time>: {c.texto}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {n.iaUsada ? (
        <p className={s.pie}>
          Esta nota se redactó con apoyo de inteligencia artificial y fue revisada y editada por {n.editor ?? n.autor}.
        </p>
      ) : null}
    </article>
  );
}
