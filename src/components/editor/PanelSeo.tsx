"use client";

import { Campo, Entrada, estilos } from "@/components/admin/ui";
import {
  descripcionEfectiva,
  SEO_DESC_MAX,
  SEO_SECUNDARIAS_MAX,
  SEO_TITULO_MAX,
  SOCIAL_DESC_MAX,
  SOCIAL_TITULO_MAX,
  tituloSeoEfectivo,
  type ReglaSeo,
} from "@/lib/notas/seo";
import s from "./editor.module.css";

export interface CamposSeo {
  seoTitulo: string;
  seoDescripcion: string;
  palabraClave: string;
  palabrasSecundarias: string[];
  socialTitulo: string;
  socialDescripcion: string;
}

const NIVEL = { verde: "Bien", amarillo: "Aviso", rojo: "Bloquea" } as const;
const ICONO = { verde: "●", amarillo: "▲", rojo: "■" } as const;

/**
 * Panel SEO del editor (SPEC 12.2): campos editables, semáforo por regla y vistas previas de Google y de la
 * tarjeta al compartir. Si un campo queda vacío se usa el titular o la bajada.
 */
export function PanelSeo({
  campos,
  cambiar,
  reglas,
  titular,
  bajada,
  imagenUrl,
  url,
  nombreMedio,
  soloLectura,
}: {
  campos: CamposSeo;
  cambiar: <K extends keyof CamposSeo>(k: K, v: CamposSeo[K]) => void;
  reglas: ReglaSeo[];
  titular: string;
  bajada: string;
  imagenUrl: string | null;
  url: string;
  nombreMedio: string;
  soloLectura: boolean;
}) {
  const titulo = tituloSeoEfectivo({ seoTitulo: campos.seoTitulo, titular: titular || "Titular de la nota" });
  const desc = descripcionEfectiva({ seoDescripcion: campos.seoDescripcion, bajada });
  const socialTitulo = campos.socialTitulo.trim() || titulo;
  const socialDesc = campos.socialDescripcion.trim() || desc;
  const dominio = url.replace(/^https?:\/\//, "").split("/")[0] ?? "";

  return (
    <section className={s.panel} aria-labelledby="seo-titulo">
      <h2 id="seo-titulo">SEO</h2>

      <ul className={s.semaforo} aria-label="Semáforo SEO">
        {reglas.map((r) => (
          <li key={r.clave} data-nivel={r.nivel}>
            <span aria-hidden="true">{ICONO[r.nivel]}</span>
            <span>
              <span className="sr-only">{NIVEL[r.nivel]}: </span>
              {r.texto}
              {r.detalle ? <small>{r.detalle}</small> : null}
            </span>
          </li>
        ))}
      </ul>

      <Campo etiqueta="Palabra clave principal" id="f-palabra-clave" ayuda="2 a 5 palabras, como la buscaría un lector.">
        <Entrada
          id="f-palabra-clave"
          value={campos.palabraClave}
          maxLength={120}
          disabled={soloLectura}
          aria-describedby="f-palabra-clave-ayuda"
          onChange={(e) => cambiar("palabraClave", e.target.value)}
        />
      </Campo>

      <Campo
        etiqueta="Palabras clave secundarias"
        id="f-secundarias"
        ayuda={`Separadas por comas, máximo ${SEO_SECUNDARIAS_MAX}. Variantes, nombres completos o preguntas.`}
      >
        <Entrada
          id="f-secundarias"
          value={campos.palabrasSecundarias.join(", ")}
          disabled={soloLectura}
          aria-describedby="f-secundarias-ayuda"
          onChange={(e) =>
            cambiar(
              "palabrasSecundarias",
              e.target.value.split(",").map((x, i, arr) => (i < arr.length - 1 ? x.trim() : x.trimStart())).slice(0, SEO_SECUNDARIAS_MAX),
            )
          }
        />
      </Campo>

      <Campo etiqueta="Título SEO" id="f-seo-titulo" ayuda={`${titulo.length} de ${SEO_TITULO_MAX}. Vacío: se usa el titular.`}>
        <Entrada
          id="f-seo-titulo"
          value={campos.seoTitulo}
          maxLength={120}
          placeholder={titular}
          disabled={soloLectura}
          aria-describedby="f-seo-titulo-ayuda"
          onChange={(e) => cambiar("seoTitulo", e.target.value)}
        />
      </Campo>

      <Campo etiqueta="Meta descripción" id="f-seo-desc" ayuda={`${desc.length} de 140 a ${SEO_DESC_MAX}. Vacía: se usa la bajada.`}>
        <textarea
          id="f-seo-desc"
          className={estilos.entrada}
          rows={3}
          value={campos.seoDescripcion}
          maxLength={320}
          placeholder={bajada}
          disabled={soloLectura}
          aria-describedby="f-seo-desc-ayuda"
          onChange={(e) => cambiar("seoDescripcion", e.target.value)}
        />
      </Campo>

      <h3 className={s.subtituloPanel}>Así se verá en Google</h3>
      <div className={s.vistaGoogle} aria-label="Vista previa en Google">
        <span className={s.vistaGoogleSitio}>
          {nombreMedio} · {dominio}
        </span>
        <span className={s.vistaGoogleTitulo}>{titulo.length > 60 ? `${titulo.slice(0, 60)}…` : titulo}</span>
        <span className={s.vistaGoogleDesc}>{desc.length > 160 ? `${desc.slice(0, 160)}…` : desc || "Sin descripción"}</span>
      </div>

      <details className={s.recientes}>
        <summary>Título y descripción para redes (opcional)</summary>
        <Campo etiqueta="Título para redes" id="f-social-titulo" ayuda="Vacío: se usa el título SEO.">
          <Entrada
            id="f-social-titulo"
            value={campos.socialTitulo}
            maxLength={SOCIAL_TITULO_MAX}
            disabled={soloLectura}
            aria-describedby="f-social-titulo-ayuda"
            onChange={(e) => cambiar("socialTitulo", e.target.value)}
          />
        </Campo>
        <Campo etiqueta="Descripción para redes" id="f-social-desc" ayuda="Vacía: se usa la meta descripción.">
          <textarea
            id="f-social-desc"
            className={estilos.entrada}
            rows={2}
            value={campos.socialDescripcion}
            maxLength={SOCIAL_DESC_MAX}
            disabled={soloLectura}
            aria-describedby="f-social-desc-ayuda"
            onChange={(e) => cambiar("socialDescripcion", e.target.value)}
          />
        </Campo>
      </details>

      <h3 className={s.subtituloPanel}>Así se verá al compartir</h3>
      <div className={s.vistaSocial} aria-label="Vista previa en WhatsApp y Facebook">
        {imagenUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- vista previa del panel, imagen ya optimizada
          <img src={imagenUrl} alt="" />
        ) : (
          <div className={s.vistaSocialSinImagen}>Imagen social automática</div>
        )}
        <span className={s.vistaSocialDominio}>{dominio.toUpperCase()}</span>
        <strong>{socialTitulo}</strong>
        <span>{socialDesc.length > 120 ? `${socialDesc.slice(0, 120)}…` : socialDesc}</span>
      </div>
    </section>
  );
}
