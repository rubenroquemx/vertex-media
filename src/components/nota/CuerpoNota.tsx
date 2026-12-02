import type { ReactNode } from "react";
import type { NodoTipTap } from "@/lib/notas/documento";
import { enlaceSeguro, urlIncrustacion } from "@/lib/notas/urls";
import { TerminoEmergente } from "./cliente/TerminoEmergente";
import s from "./nota.module.css";

/** Término que se subraya en su primera aparición: glosario o ficha de persona (SPEC 10). */
export interface TerminoCuerpo {
  texto: string;
  tipo: "glosario" | "ficha";
  titulo: string;
  subtitulo?: string | null;
  descripcion: string | null;
  enlace: string | null;
  textoEnlace: string;
}

interface Contexto {
  terminos: TerminoCuerpo[];
  usados: Set<string>;
  nota: string | null;
  enParrafo: boolean;
}

const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Parte un texto en la primera aparición de un término aún no usado (palabra completa, sin importar mayúsculas). */
function conTerminos(texto: string, ctx: Contexto, clave: number): ReactNode {
  const pendientes = ctx.terminos.filter((t) => !ctx.usados.has(t.texto.toLowerCase()));
  if (!ctx.enParrafo || !pendientes.length) return texto;
  let mejor: { i: number; largo: number; t: TerminoCuerpo } | null = null;
  for (const t of pendientes) {
    const m = new RegExp(`(?<![\\p{L}\\p{N}])${escapar(t.texto)}(?![\\p{L}\\p{N}])`, "iu").exec(texto);
    if (m && (!mejor || m.index < mejor.i)) mejor = { i: m.index, largo: m[0].length, t };
  }
  if (!mejor) return texto;
  ctx.usados.add(mejor.t.texto.toLowerCase());
  const { i, largo, t } = mejor;
  return (
    <>
      {texto.slice(0, i)}
      <TerminoEmergente key={`t${clave}`} {...t} texto={texto.slice(i, i + largo)} nota={ctx.nota} />
      {conTerminos(texto.slice(i + largo), ctx, clave + 1000)}
    </>
  );
}

/**
 * Dibuja el cuerpo de la nota desde el JSON de TipTap como elementos de React (sin insertar HTML).
 * Atributos y URLs se validan aquí: lo que no pasa no se dibuja.
 */

const texto = (v: unknown) => (typeof v === "string" ? v : "");

const VEREDICTOS: Record<string, { etiqueta: string; clase: string; icono: string }> = {
  VERDADERO: { etiqueta: "Verdadero", clase: s.veredictoVerdadero!, icono: "✓" },
  ENGANOSO: { etiqueta: "Engañoso", clase: s.veredictoEnganoso!, icono: "!" },
  FALSO: { etiqueta: "Falso", clase: s.veredictoFalso!, icono: "✕" },
};

function marcas(n: NodoTipTap, contenido: ReactNode, clave: number): ReactNode {
  let r = contenido;
  for (const m of n.marks ?? []) {
    if (m.type === "bold") r = <strong key={`b${clave}`}>{r}</strong>;
    else if (m.type === "italic") r = <em key={`i${clave}`}>{r}</em>;
    else if (m.type === "link") {
      const href = enlaceSeguro(m.attrs?.href);
      if (href) {
        const externo = !href.startsWith("/");
        r = (
          <a key={`a${clave}`} href={href} {...(externo ? { rel: "noopener noreferrer", target: "_blank" } : {})}>
            {r}
          </a>
        );
      }
    }
  }
  return r;
}

function hijos(n: NodoTipTap, ctx: Contexto): ReactNode[] {
  return (n.content ?? []).map((h, i) => nodo(h, i, ctx));
}

function nodo(n: NodoTipTap, i: number, ctx: Contexto): ReactNode {
  switch (n.type) {
    case "text": {
      // Dentro de un enlace no se subraya nada más.
      const enEnlace = n.marks?.some((m) => m.type === "link");
      const t = enEnlace ? (n.text ?? "") : conTerminos(n.text ?? "", ctx, i);
      return <span key={i}>{marcas(n, t, i)}</span>;
    }
    case "hardBreak":
      return <br key={i} />;
    case "paragraph":
      return <p key={i}>{hijos(n, { ...ctx, enParrafo: true })}</p>;
    case "heading":
      return n.attrs?.level === 3 ? <h3 key={i}>{hijos(n, ctx)}</h3> : <h2 key={i}>{hijos(n, ctx)}</h2>;
    case "bulletList":
      return <ul key={i}>{hijos(n, ctx)}</ul>;
    case "orderedList":
      return <ol key={i}>{hijos(n, ctx)}</ol>;
    case "listItem":
      return <li key={i}>{hijos(n, ctx)}</li>;
    case "horizontalRule":
      return <hr key={i} />;
    case "citaDestacada":
      return (
        <blockquote key={i} className={s.cita}>
          <p>{hijos(n, { ...ctx, enParrafo: false })}</p>
          {texto(n.attrs?.autor) ? <footer>— {texto(n.attrs?.autor)}</footer> : null}
        </blockquote>
      );
    case "imagen": {
      const src = enlaceSeguro(n.attrs?.src);
      if (!src || !src.startsWith("/media/")) return null;
      return (
        <figure key={i} className={s.figura}>
          {/* eslint-disable-next-line @next/next/no-img-element -- variantes propias ya optimizadas */}
          <img src={src} alt={texto(n.attrs?.alt)} loading="lazy" decoding="async" />
          <figcaption>
            {texto(n.attrs?.pie)} {texto(n.attrs?.credito) ? <span className={s.credito}>{texto(n.attrs?.credito)}</span> : null}
          </figcaption>
        </figure>
      );
    }
    case "video": {
      const v = urlIncrustacion(n.attrs?.url);
      if (!v) return null;
      return (
        <div key={i} className={s.video}>
          <iframe
            src={v.src}
            title={`Video de ${v.plataforma}`}
            loading="lazy"
            allow="encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </div>
      );
    }
    case "cajaContexto": {
      const url = enlaceSeguro(n.attrs?.url);
      if (!url) return null;
      return (
        <aside key={i} className={s.contexto} aria-label="Contexto">
          <span>Contexto</span>
          <a href={url}>{texto(n.attrs?.titulo) || url}</a>
        </aside>
      );
    }
    case "cajaVerificacion": {
      const v = VEREDICTOS[texto(n.attrs?.veredicto)];
      if (!v) return null;
      return (
        <aside key={i} className={s.verificacion} aria-label="Verificación">
          <p className={v.clase}>
            <span aria-hidden="true">{v.icono}</span> {v.etiqueta}
          </p>
          <p className={s.declaracion}>«{texto(n.attrs?.declaracion)}»</p>
          <p>{texto(n.attrs?.explicacion)}</p>
        </aside>
      );
    }
    case "documento": {
      const url = enlaceSeguro(n.attrs?.url);
      if (!url) return null;
      return (
        <p key={i} className={s.documento}>
          <a href={url} rel="noopener noreferrer" target="_blank">
            📄 {texto(n.attrs?.titulo) || "Documento"}
          </a>
        </p>
      );
    }
    default:
      return null;
  }
}

/**
 * `insertos`: piezas que van después de un párrafo dado (el enlace de contexto tras el 3.º, la publicidad
 * tras el 3.º y el 7.º en la fase de publicidad). La cuenta es de párrafos del primer nivel.
 */
export function CuerpoNota({
  doc,
  terminos = [],
  insertos = {},
  nota = null,
}: {
  doc: NodoTipTap;
  terminos?: TerminoCuerpo[];
  insertos?: Record<number, ReactNode>;
  nota?: string | null;
}) {
  const ctx: Contexto = { terminos, usados: new Set(), nota, enParrafo: false };
  const piezas: ReactNode[] = [];
  let parrafos = 0;
  (doc.content ?? []).forEach((h, i) => {
    piezas.push(nodo(h, i, ctx));
    if (h.type === "paragraph" && (h.content ?? []).length > 0) {
      parrafos++;
      const extra = insertos[parrafos];
      if (extra) piezas.push(<div key={`inserto-${parrafos}`}>{extra}</div>);
    }
  });
  return (
    <div className={s.cuerpo} data-cuerpo>
      {piezas}
    </div>
  );
}
