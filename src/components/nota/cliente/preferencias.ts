"use client";

import { useSyncExternalStore } from "react";

/**
 * Preferencias del lector guardadas en su navegador (SPEC 10: ajustes de lectura y Guardar, sin cuenta).
 * Se comparten entre componentes con un evento propio.
 */

const EVENTO = "vertex:preferencias";

function suscribir(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener("storage", aviso);
  };
}

function leer(llave: string): string | null {
  try {
    return localStorage.getItem(llave);
  } catch {
    return null;
  }
}

export function escribir(llave: string, valor: string | null) {
  try {
    if (valor === null) localStorage.removeItem(llave);
    else localStorage.setItem(llave, valor);
  } catch {
    // Navegación privada: no se recuerda.
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function usePreferencia(llave: string): string | null {
  return useSyncExternalStore(
    suscribir,
    () => leer(llave),
    () => null,
  );
}

// ───── Tamaño de letra y modo limpio ─────

export const LLAVE_LETRA = "vertex-letra";
export const LLAVE_LIMPIO = "vertex-limpio";
export const ESCALAS = [0.9, 1, 1.1, 1.22, 1.35] as const;

export function nivelLetra(v: string | null): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n < ESCALAS.length ? n : 1;
}

// ───── Notas guardadas ─────

export const LLAVE_GUARDADAS = "vertex-guardadas";
export interface NotaGuardada {
  ruta: string;
  titular: string;
}

export function leerGuardadas(v: string | null): NotaGuardada[] {
  try {
    const l = JSON.parse(v ?? "[]") as unknown;
    return Array.isArray(l)
      ? l.filter((x): x is NotaGuardada => typeof x?.ruta === "string" && x.ruta.startsWith("/") && typeof x?.titular === "string").slice(0, 100)
      : [];
  } catch {
    return [];
  }
}
