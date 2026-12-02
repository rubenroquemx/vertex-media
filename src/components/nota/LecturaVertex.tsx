import Link from "next/link";
import { contarEnfoques, esGrupo, GRUPOS_AFECTADOS, textoImpacto } from "@/lib/notas/lectura";
import { BarraApilada } from "./Barras";
import s from "./lectura.module.css";

/**
 * "La lectura de Vertex" (SPEC 10.4): valor propio en un vistazo, debajo del titular y antes del texto.
 * Sustituye al recuadro "Qué pasó / Por qué importa / Qué sigue". Las barras llevan texto equivalente.
 */

export interface DatosLectura {
  porQueImporta: string | null;
  quePaso: string | null;
  queSigue: string | null;
  queFaltaSaber: string | null;
  impactoTabasco: number | null;
  impactoNacional: number | null;
  gruposAfectados: string[];
  municipio: string | null;
  enfoques: Array<{ medio: string; url: string; enfoque: "FAVORABLE" | "NEUTRAL" | "CRITICO"; justificacion: string }>;
}

const NOMBRE_ENFOQUE = { FAVORABLE: "Favorable", NEUTRAL: "Neutral", CRITICO: "Crítico" } as const;

function Impacto({ donde, nivel }: { donde: "Tabasco" | "nacional"; nivel: number }) {
  return (
    <div className={s.impacto}>
      <span className={s.impactoTexto}>
        {donde === "Tabasco" ? "Impacto en Tabasco" : "Impacto nacional"} · <strong>{nivel} de 5</strong>
      </span>
      <span className={s.segmentos} role="img" aria-label={textoImpacto(donde, nivel)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} data-lleno={i <= nivel} />
        ))}
      </span>
    </div>
  );
}

export function LecturaVertex({ d }: { d: DatosLectura }) {
  const conteo = contarEnfoques(d.enfoques.map((e) => e.enfoque));
  const grupos = d.gruposAfectados.filter(esGrupo);
  const hayAlgo = d.porQueImporta || d.quePaso || d.queSigue || d.queFaltaSaber || d.impactoTabasco || d.impactoNacional;
  if (!hayAlgo) return null;
  return (
    <section className={s.lectura} aria-labelledby="lectura-titulo">
      <div className={s.cabecera}>
        <h2 id="lectura-titulo">La lectura de Vertex</h2>
        <Link href="/como-medimos">¿Cómo la hacemos?</Link>
      </div>

      {d.porQueImporta ? (
        <div className={s.porQue}>
          <span className={s.icono} aria-hidden="true">
            !
          </span>
          <div>
            <h3>Por qué te importa</h3>
            <p>{d.porQueImporta}</p>
          </div>
        </div>
      ) : null}

      {d.quePaso ? (
        <div className={s.fila}>
          <h3>Qué pasó</h3>
          <p>{d.quePaso}</p>
        </div>
      ) : null}

      {d.impactoTabasco || d.impactoNacional ? (
        <div className={s.impactos}>
          {d.impactoTabasco ? <Impacto donde="Tabasco" nivel={d.impactoTabasco} /> : null}
          {d.impactoNacional ? <Impacto donde="nacional" nivel={d.impactoNacional} /> : null}
        </div>
      ) : null}

      {grupos.length ? (
        <div className={s.fila}>
          <h3>A quién afecta</h3>
          <ul className={s.grupos}>
            {grupos.map((g) => (
              <li key={g}>
                <span aria-hidden="true">{GRUPOS_AFECTADOS[g].icono}</span>{" "}
                {g === "municipio" && d.municipio ? d.municipio : GRUPOS_AFECTADOS[g].texto}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {conteo ? (
        <details className={s.medios}>
          <summary>
            <span className={s.mediosTitulo}>Cómo lo cuentan los medios</span>
            <span className={s.mediosConteo}>
              {conteo.total} medios: {conteo.favorable} favorable · {conteo.neutral} neutral · {conteo.critico} crítico
            </span>
            <BarraApilada
              className={s.barraMedios}
              partes={[
                { valor: conteo.favorable, clase: s.mFavorable },
                { valor: conteo.neutral, clase: s.mNeutral },
                { valor: conteo.critico, clase: s.mCritico },
              ]}
            />
            <span className={s.inclinacion}>
              {conteo.inclinacion === "favorable"
                ? "▼ La cobertura se inclina a favor del actor principal."
                : conteo.inclinacion === "critico"
                  ? "▼ La cobertura se inclina en contra del actor principal."
                  : "La cobertura está equilibrada."}{" "}
              Ver la lista.
            </span>
          </summary>
          <ul className={s.listaMedios}>
            {d.enfoques.map((e, i) => (
              <li key={i}>
                <a href={e.url} rel="noopener nofollow" target="_blank">
                  {e.medio}
                </a>{" "}
                · <strong>{NOMBRE_ENFOQUE[e.enfoque]}</strong>
                {e.justificacion ? `: ${e.justificacion}` : ""}
              </li>
            ))}
          </ul>
          <p className={s.nota}>
            Clasificación de Vertex sobre el enfoque de la cobertura de este hecho, no sobre los medios.{" "}
            <Link href="/como-medimos">¿Cómo lo medimos?</Link>
          </p>
        </details>
      ) : null}

      {d.queFaltaSaber || d.queSigue ? (
        <div className={s.pie}>
          {d.queFaltaSaber ? (
            <p>
              <span className={s.iconoPequeno} aria-hidden="true">
                ?
              </span>{" "}
              <strong>Falta saber:</strong> {d.queFaltaSaber}
            </p>
          ) : null}
          {d.queSigue ? (
            <p>
              <strong>Qué sigue:</strong> <span className={s.chip}>{d.queSigue}</span>
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
