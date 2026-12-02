"use client";

import { useEffect, useRef, useState } from "react";
import { eventoClic } from "./evento";
import { escribir, leerGuardadas, LLAVE_GUARDADAS, usePreferencia } from "./preferencias";
import s from "./cliente.module.css";

/**
 * Escuchar (voz del navegador), Guardar (en el navegador, sin cuenta) y Compartir (SPEC 10).
 * `barra` es la barra inferior fija del celular, que suma "Siguiente nota".
 */
export function HerramientasNota({
  id,
  ruta,
  titular,
  minutos,
  siguiente,
  barra = false,
}: {
  id: string | null;
  ruta: string | null;
  titular: string;
  minutos: number;
  siguiente?: { ruta: string; titular: string } | null;
  barra?: boolean;
}) {
  const [hablando, setHablando] = useState(false);
  const [puedeHablar, setPuedeHablar] = useState(false);
  const [compartir, setCompartir] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const voz = useRef<SpeechSynthesisUtterance | null>(null);
  const guardadas = leerGuardadas(usePreferencia(LLAVE_GUARDADAS));
  const guardada = ruta ? guardadas.some((g) => g.ruta === ruta) : false;

  useEffect(() => {
    // speechSynthesis solo existe en el navegador; se revisa al montar.
    const t = setTimeout(() => setPuedeHablar(typeof window !== "undefined" && "speechSynthesis" in window), 0);
    return () => {
      clearTimeout(t);
      if (voz.current) window.speechSynthesis?.cancel();
    };
  }, []);

  function escuchar() {
    const sintesis = window.speechSynthesis;
    if (hablando) {
      sintesis.cancel();
      setHablando(false);
      return;
    }
    const nota = document.querySelector<HTMLElement>("[data-nota]");
    const partes = [
      nota?.querySelector("h1")?.textContent,
      ...Array.from(nota?.querySelectorAll("[data-cuerpo] p, [data-cuerpo] h2, [data-cuerpo] h3, [data-cuerpo] li") ?? []).map(
        (e) => e.textContent,
      ),
    ].filter(Boolean);
    const u = new SpeechSynthesisUtterance(partes.join(". "));
    u.lang = "es-MX";
    const espanol = sintesis.getVoices().find((v) => v.lang.startsWith("es-MX")) ?? sintesis.getVoices().find((v) => v.lang.startsWith("es"));
    if (espanol) u.voice = espanol;
    u.onend = () => setHablando(false);
    u.onerror = () => setHablando(false);
    voz.current = u;
    sintesis.cancel();
    sintesis.speak(u);
    setHablando(true);
    eventoClic("escuchar", id);
  }

  function guardar() {
    if (!ruta) return;
    const lista = guardada ? guardadas.filter((g) => g.ruta !== ruta) : [{ ruta, titular }, ...guardadas];
    escribir(LLAVE_GUARDADAS, JSON.stringify(lista.slice(0, 100)));
    if (!guardada) eventoClic("guardar", id);
  }

  const url = typeof window !== "undefined" && ruta ? new URL(ruta, window.location.origin).toString() : "";
  const texto = encodeURIComponent(`${titular} ${url}`);

  async function abrirCompartir() {
    eventoClic("compartir", id);
    if (barra && navigator.share) {
      try {
        await navigator.share({ title: titular, url });
        return;
      } catch {
        // El lector canceló o no se pudo: se muestra el menú propio.
      }
    }
    setCompartir((v) => !v);
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <div className={barra ? s.barraInferior : s.herramientas}>
      {puedeHablar ? (
        <button type="button" onClick={escuchar} aria-pressed={hablando}>
          <span aria-hidden="true">{hablando ? "■" : "▶"}</span> {hablando ? "Detener" : `Escuchar${barra ? "" : ` · ${minutos} min`}`}
        </button>
      ) : null}
      <button type="button" onClick={guardar} aria-pressed={guardada}>
        <span aria-hidden="true">{guardada ? "★" : "☆"}</span> {guardada ? "Guardada" : "Guardar"}
      </button>
      <div className={s.compartirContenedor}>
        <button type="button" onClick={() => void abrirCompartir()} aria-expanded={compartir}>
          <span aria-hidden="true">↗</span> Compartir
        </button>
        {compartir ? (
          <ul className={s.menuCompartir}>
            <li>
              <a href={`https://wa.me/?text=${texto}`} target="_blank" rel="noopener noreferrer">
                WhatsApp
              </a>
            </li>
            <li>
              <a
                href={`https://x.com/intent/post?text=${encodeURIComponent(titular)}&url=${encodeURIComponent(url)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                X
              </a>
            </li>
            <li>
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">
                Facebook
              </a>
            </li>
            <li>
              <button type="button" onClick={() => void copiar()}>
                {copiado ? "Enlace copiado" : "Copiar enlace"}
              </button>
            </li>
          </ul>
        ) : null}
      </div>
      {barra && siguiente ? (
        <a href={siguiente.ruta} onClick={() => eventoClic("siguiente", id)}>
          Siguiente <span aria-hidden="true">→</span>
          <span className="sr-only">: {siguiente.titular}</span>
        </a>
      ) : null}
      <span className="sr-only" aria-live="polite">
        {copiado ? "Enlace copiado" : ""}
      </span>
    </div>
  );
}
