"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import s from "./portada.module.css";

/** Filtro rápido de "Lo último" (lienzo v2, anotación 4): Todo / Nacional / Tabasco sin salir de la portada. */
export function FiltroLoUltimo({ children }: { children: ReactNode }) {
  const [filtro, setFiltro] = useState<"TODO" | "NACIONAL" | "TABASCO">("TODO");
  const opciones = [
    ["TODO", "Todo"],
    ["NACIONAL", "● Nacional"],
    ["TABASCO", "◆ Tabasco"],
  ] as const;
  return (
    <div className={s.filtroUltimo} data-filtro={filtro}>
      <div role="group" aria-label="Filtrar Lo último" className={s.chips}>
        {opciones.map(([v, t]) => (
          <button key={v} type="button" aria-pressed={filtro === v} onClick={() => setFiltro(v)}>
            {t}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

/** "Escuchar resumen" de Lo esencial hoy: lo lee la voz del navegador (PLAN-FASE-2 1.2). */
export function EscucharResumen({ lineas, minutos }: { lineas: string[]; minutos: number }) {
  const [hablando, setHablando] = useState(false);
  const [puede, setPuede] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPuede("speechSynthesis" in window), 0);
    return () => {
      clearTimeout(t);
      window.speechSynthesis?.cancel();
    };
  }, []);
  if (!puede) return null;
  return (
    <button
      type="button"
      className={s.escuchar}
      aria-pressed={hablando}
      onClick={() => {
        const sintesis = window.speechSynthesis;
        if (hablando) {
          sintesis.cancel();
          setHablando(false);
          return;
        }
        const u = new SpeechSynthesisUtterance(["Lo esencial hoy.", ...lineas].join(". "));
        u.lang = "es-MX";
        u.onend = () => setHablando(false);
        sintesis.cancel();
        sintesis.speak(u);
        setHablando(true);
      }}
    >
      <span aria-hidden="true">{hablando ? "■" : "▶"}</span> {hablando ? "Detener" : `Escuchar resumen · ${minutos} min`}
    </button>
  );
}

/** "Elige tu municipio": un select que lleva a su página (con los enlaces del mapa como respaldo). */
export function ElegirMunicipio({ municipios }: { municipios: Array<{ nombre: string; slug: string }> }) {
  const router = useRouter();
  const [slug, setSlug] = useState(municipios.find((m) => m.slug === "centro")?.slug ?? municipios[0]?.slug ?? "");
  const nombre = municipios.find((m) => m.slug === slug)?.nombre ?? "";
  return (
    <div className={s.elegir}>
      <label htmlFor="elige-municipio">Elige tu municipio</label>
      <select id="elige-municipio" value={slug} onChange={(e) => setSlug(e.target.value)}>
        {municipios.map((m) => (
          <option key={m.slug} value={m.slug}>
            {m.nombre}
          </option>
        ))}
      </select>
      <p>Noticias, presidencia municipal, cabildo y obras de tu municipio.</p>
      <a
        href={`/tabasco/${slug}`}
        onClick={(e) => {
          e.preventDefault();
          router.push(`/tabasco/${slug}`);
        }}
      >
        Ver {nombre} →
      </a>
    </div>
  );
}
