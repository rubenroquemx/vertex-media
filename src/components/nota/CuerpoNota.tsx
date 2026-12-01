import type { ReactNode } from "react";
import type { NodoTipTap } from "@/lib/notas/documento";
import { enlaceSeguro, urlIncrustacion } from "@/lib/notas/urls";
import s from "./nota.module.css";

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

function hijos(n: NodoTipTap): ReactNode[] {
  return (n.content ?? []).map((h, i) => nodo(h, i));
}

function nodo(n: NodoTipTap, i: number): ReactNode {
  switch (n.type) {
    case "text":
      return <span key={i}>{marcas(n, n.text ?? "", i)}</span>;
    case "hardBreak":
      return <br key={i} />;
    case "paragraph":
      return <p key={i}>{hijos(n)}</p>;
    case "heading":
      return n.attrs?.level === 3 ? <h3 key={i}>{hijos(n)}</h3> : <h2 key={i}>{hijos(n)}</h2>;
    case "bulletList":
      return <ul key={i}>{hijos(n)}</ul>;
    case "orderedList":
      return <ol key={i}>{hijos(n)}</ol>;
    case "listItem":
      return <li key={i}>{hijos(n)}</li>;
    case "horizontalRule":
      return <hr key={i} />;
    case "citaDestacada":
      return (
        <blockquote key={i} className={s.cita}>
          <p>{hijos(n)}</p>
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

export function CuerpoNota({ doc }: { doc: NodoTipTap }) {
  return <div className={s.cuerpo}>{hijos(doc)}</div>;
}
