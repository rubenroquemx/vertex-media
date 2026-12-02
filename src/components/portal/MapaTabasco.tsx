import { MAPA_MUNICIPIOS } from "@/lib/municipios";
import s from "./mapa.module.css";

/**
 * Mapa esquemático de Tabasco (PLAN-FASE-2 1.2): una casilla por municipio. Con `enlaces`, cada casilla lleva a
 * la página del municipio. Siempre acompañado de la lista en texto (accesible y para el lector de pantalla).
 */
const ANCHO = 136;
const ALTO = 56;
const SEP = 6;

export function MapaTabasco({
  resaltados = {},
  enlaces = false,
  titulo,
}: {
  /** slug → dato opcional ("" si solo se resalta) */
  resaltados?: Record<string, string>;
  enlaces?: boolean;
  titulo: string;
}) {
  const cols = 7;
  const filas = 4;
  const w = cols * (ANCHO + SEP);
  const h = filas * (ALTO + SEP);
  return (
    // Con enlaces es un grupo de controles (no una imagen: no se pueden anidar controles en una imagen).
    <svg viewBox={`0 0 ${w} ${h}`} className={s.mapa} role={enlaces ? "group" : "img"} aria-label={titulo}>
      {MAPA_MUNICIPIOS.map((m) => {
        const x = m.col * (ANCHO + SEP);
        const y = m.fila * (ALTO + SEP);
        const activo = Object.hasOwn(resaltados, m.slug);
        const dato = resaltados[m.slug];
        const casilla = (
          <g className={activo ? s.activo : s.casilla}>
            <rect x={x} y={y} width={ANCHO} height={ALTO} rx={6} />
            <text x={x + ANCHO / 2} y={y + (dato ? ALTO / 2 - 4 : ALTO / 2 + 5)} textAnchor="middle">
              {m.nombre}
            </text>
            {dato ? (
              <text x={x + ANCHO / 2} y={y + ALTO / 2 + 14} textAnchor="middle" className={s.dato}>
                {dato}
              </text>
            ) : null}
          </g>
        );
        return enlaces ? (
          <a key={m.slug} href={`/tabasco/${m.slug}`} aria-label={`Noticias de ${m.nombre}`}>
            {casilla}
          </a>
        ) : (
          <g key={m.slug} aria-hidden="true">
            {casilla}
          </g>
        );
      })}
    </svg>
  );
}
