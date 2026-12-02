"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CategoriaHistoria, TarjetaHistoria } from "@/server/historias";
import { eventoClic } from "@/components/nota/cliente/evento";
import s from "./historias.module.css";

/**
 * Historias del día (SPEC 10.2), como un estado: pantalla completa en 9:16, una barra por tarjeta, 6 s por
 * tarjeta. Tocar a la derecha = siguiente; a la izquierda = anterior; mantener = pausa; deslizar a los lados =
 * otra categoría; hacia abajo = cerrar; hacia arriba (o la flecha) = leer la nota. Teclado: flechas, Espacio,
 * Enter y Esc. Con "reducir movimiento": sin cubo y sin avance automático.
 */

const DURACION = 6000;
const LLAVE_VISTAS = "vertex-historias-vistas";
const LLAVE_VOLVER = "vertex-historia-volver";
const EVENTO = "vertex:historias";

function leerVistas(): string {
  try {
    return localStorage.getItem(LLAVE_VISTAS) ?? "[]";
  } catch {
    return "[]";
  }
}

function marcarVista(id: string) {
  try {
    const l = JSON.parse(leerVistas()) as string[];
    if (!l.includes(id)) {
      localStorage.setItem(LLAVE_VISTAS, JSON.stringify([...l, id].slice(-400)));
      window.dispatchEvent(new Event(EVENTO));
    }
  } catch {
    // Sin almacenamiento: los círculos no recuerdan lo visto.
  }
}

function suscribir(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener("storage", aviso);
  };
}

function useVistas(): Set<string> {
  const crudo = useSyncExternalStore(suscribir, leerVistas, () => "[]");
  try {
    return new Set(JSON.parse(crudo) as string[]);
  } catch {
    return new Set();
  }
}

function useMenosMovimiento(): boolean {
  return useSyncExternalStore(
    (aviso) => {
      const m = window.matchMedia("(prefers-reduced-motion: reduce)");
      m.addEventListener("change", aviso);
      return () => m.removeEventListener("change", aviso);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

function Tarjeta({ t, esencial }: { t: TarjetaHistoria; esencial: string[] }) {
  if (t.tipo === "ESENCIAL") {
    return (
      <div className={s.esencial}>
        <h2>Lo esencial hoy</h2>
        <ol>
          {esencial.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ol>
      </div>
    );
  }
  return (
    <>
      {t.imagen ? (
        <picture>
          {t.imagen.avif ? <source type="image/avif" srcSet={t.imagen.avif} sizes="(max-width: 600px) 100vw, 480px" /> : null}
          <source type="image/webp" srcSet={t.imagen.webp} sizes="(max-width: 600px) 100vw, 480px" />
          <img src={t.imagen.src} alt="" className={s.fondo} />
        </picture>
      ) : (
        <div className={s.sinFoto} />
      )}
      <div className={s.degradado} />
      <p className={s.titular}>{t.titular}</p>
    </>
  );
}

export function Historias({ categorias, esencial }: { categorias: CategoriaHistoria[]; esencial: string[] }) {
  const vistas = useVistas();
  const menosMovimiento = useMenosMovimiento();
  const [pos, setPos] = useState<{ cat: number; idx: number } | null>(null);
  const [pausada, setPausada] = useState(false);
  const [giro, setGiro] = useState<"" | "izq" | "der">("");
  const barra = useRef<HTMLSpanElement>(null);
  const dialogo = useRef<HTMLDivElement>(null);
  const origen = useRef<HTMLButtonElement | null>(null);
  const toque = useRef<{ x: number; y: number; espera: ReturnType<typeof setTimeout> | null; sostenido: boolean } | null>(null);
  const progreso = useRef(0);

  const cat = pos ? categorias[pos.cat] : null;
  const tarjeta = cat && pos ? cat.tarjetas[pos.idx] : null;

  const cerrar = useCallback(() => {
    setPos(null);
    setPausada(false);
    origen.current?.focus();
  }, []);

  const abrirCategoria = useCallback(
    (i: number, idx = 0) => {
      if (!categorias[i]) return;
      setPos({ cat: i, idx });
      progreso.current = 0;
      eventoClic("historia", null);
    },
    [categorias],
  );

  /** Siguiente categoría no vista (después de la actual y luego desde el inicio). */
  const siguienteCategoria = useCallback(
    (desde: number) => {
      const orden = [...categorias.keys()].map((k) => (desde + 1 + k) % categorias.length).filter((k) => k !== desde);
      return orden.find((k) => categorias[k]!.tarjetas.some((t) => !vistas.has(t.id))) ?? -1;
    },
    [categorias, vistas],
  );

  const siguiente = useCallback(() => {
    setPos((p) => {
      if (!p) return p;
      const c = categorias[p.cat]!;
      progreso.current = 0;
      if (p.idx + 1 < c.tarjetas.length) return { ...p, idx: p.idx + 1 };
      eventoClic("historia_final", null);
      const k = siguienteCategoria(p.cat);
      if (k < 0) {
        setTimeout(cerrar, 0);
        return p;
      }
      return { cat: k, idx: 0 };
    });
  }, [categorias, siguienteCategoria, cerrar]);

  const anterior = useCallback(() => {
    setPos((p) => {
      if (!p) return p;
      progreso.current = 0;
      if (p.idx > 0) return { ...p, idx: p.idx - 1 };
      if (p.cat > 0) return { cat: p.cat - 1, idx: categorias[p.cat - 1]!.tarjetas.length - 1 };
      return p;
    });
  }, [categorias]);

  const cambiarCategoria = useCallback(
    (dir: 1 | -1) => {
      setPos((p) => {
        if (!p) return p;
        const k = p.cat + dir;
        if (k < 0 || k >= categorias.length) return p;
        progreso.current = 0;
        if (!menosMovimiento) setGiro(dir === 1 ? "izq" : "der");
        return { cat: k, idx: 0 };
      });
    },
    [categorias.length, menosMovimiento],
  );

  const leerNota = useCallback(() => {
    if (!tarjeta || !pos || !cat) return;
    eventoClic("historia_nota", tarjeta.notaId);
    try {
      // Al volver con "Atrás", la historia sigue donde se quedó.
      sessionStorage.setItem(LLAVE_VOLVER, JSON.stringify({ clave: cat.clave, idx: pos.idx }));
    } catch {
      // sin almacenamiento de sesión
    }
    window.location.assign(tarjeta.ruta);
  }, [tarjeta, pos, cat]);

  // Volver desde una nota: reabrir la historia en la misma tarjeta.
  useEffect(() => {
    let guardada: string | null = null;
    try {
      guardada = sessionStorage.getItem(LLAVE_VOLVER);
      sessionStorage.removeItem(LLAVE_VOLVER);
    } catch {
      return;
    }
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (!guardada || nav?.type !== "back_forward") return;
    const { clave, idx } = JSON.parse(guardada) as { clave: string; idx: number };
    const i = categorias.findIndex((c) => c.clave === clave);
    if (i >= 0) {
      const t = setTimeout(() => setPos({ cat: i, idx: Math.min(idx, categorias[i]!.tarjetas.length - 1) }), 0);
      return () => clearTimeout(t);
    }
  }, [categorias]);

  // Marcar la tarjeta como vista, foco en el diálogo y bloquear el desplazamiento de la página.
  useEffect(() => {
    if (!tarjeta) return;
    marcarVista(tarjeta.id);
    eventoClic("historia_tarjeta", tarjeta.notaId);
  }, [tarjeta]);

  useEffect(() => {
    if (!pos) return;
    dialogo.current?.focus();
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, [pos === null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Avance automático (no con "reducir movimiento" ni en pausa).
  useEffect(() => {
    if (!pos || menosMovimiento || pausada) return;
    let anterior = performance.now();
    let id = 0;
    const paso = (t: number) => {
      progreso.current += t - anterior;
      anterior = t;
      if (barra.current) barra.current.style.transform = `scaleX(${Math.min(1, progreso.current / DURACION)})`;
      if (progreso.current >= DURACION) {
        siguiente();
        return;
      }
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [pos, menosMovimiento, pausada, siguiente]);

  if (!categorias.length) return null;

  return (
    <>
      <nav className={s.circulos} aria-label="Historias del día">
        <ul>
          {categorias.map((c, i) => {
            const nueva = c.tarjetas.some((t) => !vistas.has(t.id));
            const portada = c.tarjetas.find((t) => t.imagen)?.imagen;
            return (
              <li key={c.clave}>
                <button
                  type="button"
                  className={s.circulo}
                  data-nueva={nueva}
                  onClick={(e) => {
                    origen.current = e.currentTarget;
                    abrirCategoria(i);
                  }}
                  aria-label={`${c.nombre}: ${c.tarjetas.length} ${c.tarjetas.length === 1 ? "tarjeta" : "tarjetas"}${nueva ? ", con novedades" : ", ya vista"}`}
                >
                  <span className={s.anillo}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- recorte propio */}
                    {portada ? <img src={portada.src} alt="" loading="lazy" /> : <span className={s.inicial}>{c.nombre[0]}</span>}
                  </span>
                  <span className={s.nombre}>{c.nombre}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {pos && cat && tarjeta ? (
        <div
          ref={dialogo}
          className={s.capa}
          role="dialog"
          aria-modal="true"
          aria-label={`Historias: ${cat.nombre}`}
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === "Escape") cerrar();
            else if (e.key === "ArrowRight") siguiente();
            else if (e.key === "ArrowLeft") anterior();
            else if (e.key === "ArrowUp" || (e.key === "Enter" && e.target === e.currentTarget)) leerNota();
            else if (e.key === " " && e.target === e.currentTarget) setPausada((v) => !v);
            else if (e.key === "PageDown") cambiarCategoria(1);
            else if (e.key === "PageUp") cambiarCategoria(-1);
            else return;
            e.preventDefault();
          }}
        >
          <div
            key={`${pos.cat}`}
            className={s.columna}
            data-giro={giro}
            onAnimationEnd={() => setGiro("")}
            onPointerDown={(e) => {
              const espera = setTimeout(() => {
                if (toque.current) toque.current.sostenido = true;
                setPausada(true);
              }, 250);
              toque.current = { x: e.clientX, y: e.clientY, espera, sostenido: false };
            }}
            onPointerUp={(e) => {
              const t = toque.current;
              toque.current = null;
              if (!t) return;
              if (t.espera) clearTimeout(t.espera);
              if ((e.target as HTMLElement).closest("button")) return;
              if (t.sostenido) {
                setPausada(false);
                return;
              }
              const dx = e.clientX - t.x;
              const dy = e.clientY - t.y;
              if (Math.abs(dy) > Math.abs(dx) && dy > 80) cerrar();
              else if (Math.abs(dy) > Math.abs(dx) && dy < -60) leerNota();
              else if (Math.abs(dx) > 60) cambiarCategoria(dx < 0 ? 1 : -1);
              else {
                const r = e.currentTarget.getBoundingClientRect();
                if (e.clientX - r.left < r.width / 3) anterior();
                else siguiente();
              }
            }}
            onPointerCancel={() => {
              if (toque.current?.espera) clearTimeout(toque.current.espera);
              toque.current = null;
            }}
          >
            <div className={s.barras} aria-hidden="true">
              {cat.tarjetas.map((t, i) => (
                <span key={t.id} className={s.pista}>
                  {i < pos.idx ? <span className={s.llena} /> : i === pos.idx ? <span ref={barra} className={s.avance} /> : null}
                </span>
              ))}
            </div>
            <p className="sr-only" aria-live="polite">
              {cat.nombre}. Tarjeta {pos.idx + 1} de {cat.tarjetas.length}: {tarjeta.titular}
            </p>
            <Tarjeta t={tarjeta} esencial={esencial} />
            {/* Precarga solo la siguiente imagen (10.2). */}
            {cat.tarjetas[pos.idx + 1]?.imagen ? (
              // eslint-disable-next-line @next/next/no-img-element -- precarga
              <img src={cat.tarjetas[pos.idx + 1]!.imagen!.src} alt="" className={s.precarga} aria-hidden="true" />
            ) : null}
            <button type="button" className={s.cerrar} onClick={cerrar} aria-label="Cerrar historias">
              ×
            </button>
            {tarjeta.tipo === "NOTA" ? (
              <button type="button" className={s.leer} onClick={leerNota} aria-label={`Leer la nota: ${tarjeta.titular}`}>
                <span aria-hidden="true">˄</span>
              </button>
            ) : null}
            {menosMovimiento || pausada ? (
              <div className={s.controles}>
                <button type="button" onClick={anterior} aria-label="Tarjeta anterior">
                  ‹
                </button>
                {pausada && !menosMovimiento ? <span>En pausa</span> : null}
                <button type="button" onClick={siguiente} aria-label="Tarjeta siguiente">
                  ›
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
