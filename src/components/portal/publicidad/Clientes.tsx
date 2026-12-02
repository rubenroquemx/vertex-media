"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { eventoAnuncio, eventoClic } from "@/components/nota/cliente/evento";
import type { ImagenPublica } from "@/lib/imagenes";
import s from "./publicidad.module.css";

/** Anuncio de imagen (10.6): cuenta la impresión al verse y el clic, sin cookies. */
export function AnuncioImagen({ id, imagen, url, alt }: { id: string; imagen: ImagenPublica; url: string; alt: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const o = new IntersectionObserver(
      (e) => {
        if (e.some((x) => x.isIntersecting)) {
          eventoAnuncio(id, "ver");
          o.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    o.observe(el);
    return () => o.disconnect();
  }, [id]);
  return (
    <a ref={ref} href={url} rel="sponsored noopener" target="_blank" onClick={() => eventoAnuncio(id, "clic")}>
      <picture>
        {imagen.webp ? <source type="image/webp" srcSet={imagen.webp} sizes="(max-width: 767px) 100vw, 970px" /> : null}
        <img src={imagen.src} alt={alt} width={imagen.ancho} height={imagen.alto} loading="lazy" decoding="async" />
      </picture>
    </a>
  );
}

// ───── AdSense: solo unidades manuales, cargadas en diferido (10.6) ─────

const LLAVE = "vertex-anuncios";
const EVENTO = "vertex:anuncios";

function leerDecision(): string {
  try {
    return localStorage.getItem(LLAVE) ?? "";
  } catch {
    return "";
  }
}

function useDecision(): string {
  return useSyncExternalStore(
    (aviso) => {
      window.addEventListener(EVENTO, aviso);
      return () => window.removeEventListener(EVENTO, aviso);
    },
    leerDecision,
    () => "pendiente",
  );
}

type Adsbygoogle = Array<object> & { requestNonPersonalizedAds?: number };

export function AnuncioAdsense({ cliente, slot }: { cliente: string; slot: string }) {
  const decision = useDecision();
  const cargado = useRef(false);
  useEffect(() => {
    if (decision === "pendiente" || cargado.current) return;
    cargado.current = true;
    const w = window as unknown as { adsbygoogle?: Adsbygoogle };
    w.adsbygoogle = w.adsbygoogle ?? ([] as unknown as Adsbygoogle);
    // Sin aceptar, anuncios no personalizados (14.2 y 10.6).
    if (decision !== "si") w.adsbygoogle.requestNonPersonalizedAds = 1;
    if (!document.querySelector("script[data-vertex-adsense]")) {
      const sc = document.createElement("script");
      sc.async = true;
      sc.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${cliente}`;
      sc.crossOrigin = "anonymous";
      sc.dataset.vertexAdsense = "1";
      document.head.appendChild(sc);
    }
    try {
      w.adsbygoogle.push({});
    } catch {
      // Si AdSense no carga, el espacio queda vacío.
    }
  }, [decision, cliente]);
  return <ins className={`adsbygoogle ${s.adsense}`} data-ad-client={cliente} data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />;
}

/** Aviso breve de cookies: solo cuando hay AdSense (10.6, 14.2). Permite rechazar los anuncios personalizados. */
export function AvisoCookies() {
  const decision = useDecision();
  const [cerrado, setCerrado] = useState(false);
  if (decision !== "" || cerrado) return null;
  const elegir = (v: "si" | "no") => {
    try {
      localStorage.setItem(LLAVE, v);
    } catch {
      // sin almacenamiento: se pregunta en la siguiente visita
    }
    setCerrado(true);
    window.dispatchEvent(new Event(EVENTO));
  };
  return (
    <div className={s.cookies} role="region" aria-label="Aviso de cookies">
      <p>
        Mostramos anuncios de Google, que pueden usar cookies para personalizarlos. Puedes rechazar los anuncios personalizados.{" "}
        <Link href="/cookies">Política de cookies</Link>
      </p>
      <div>
        <button type="button" onClick={() => elegir("no")}>
          Rechazar anuncios personalizados
        </button>
        <button type="button" onClick={() => elegir("si")}>
          Aceptar
        </button>
      </div>
    </div>
  );
}

/** Aviso "Datos en Vertex" (10.7): enlace normal a la app, marcado como "De la casa". */
export function EnlaceVertex({ url, nota, children }: { url: string; nota: string; children: React.ReactNode }) {
  return (
    <a href={url} rel="noopener" target="_blank" onClick={() => eventoClic("vertex", nota)}>
      {children}
    </a>
  );
}
