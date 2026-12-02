import "server-only";
import type { Metadata } from "next";
import type { DatosPlantilla } from "@/components/nota/PlantillaNota";
import { env } from "@/server/env";

/**
 * Etiquetas para redes en cada página (SPEC 14.3): Open Graph, artículo y X. Todas las URLs absolutas salen de
 * SITE_URL. La imagen social de 1200×630 y la tarjeta tipográfica de respaldo llegan con la fototeca.
 */

export function urlAbsoluta(ruta: string): string {
  return new URL(ruta, env().SITE_URL).toString();
}

const recortar = (t: string, max: number) => (t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`);

export function metadatosNota(n: DatosPlantilla, medio: string): Metadata {
  const url = n.ruta ? urlAbsoluta(n.ruta) : undefined;
  // SEO (12.2): lo escrito en el panel SEO; si está vacío, el titular y la bajada.
  const titulo = n.seo?.titulo?.trim() || n.titular;
  const descripcion = recortar(n.seo?.descripcion?.trim() || n.bajada || n.lectura.porQueImporta || n.titular, 160);
  const socialTitulo = n.seo?.socialTitulo?.trim() || titulo;
  const socialDescripcion = recortar(n.seo?.socialDescripcion?.trim() || descripcion, 200);
  const img = n.imagenSocial ?? n.imagen;
  const imagen = img
    ? [{ url: urlAbsoluta(img.src), width: Math.min(1200, img.ancho), height: Math.round((Math.min(1200, img.ancho) * img.alto) / img.ancho), alt: img.alt }]
    : undefined;
  const temas = n.etiquetas.map((t) => t.nombre);
  return {
    title: { absolute: `${recortar(titulo, 65)} | ${medio}` },
    description: descripcion,
    keywords: n.seo?.palabras.length ? n.seo.palabras : undefined,
    alternates: url ? { canonical: url } : undefined,
    robots: { index: true, follow: true, "max-image-preview": "large" },
    openGraph: {
      type: "article",
      locale: "es_MX",
      siteName: medio,
      title: socialTitulo,
      description: socialDescripcion,
      url,
      images: imagen,
      publishedTime: n.publicadaEn ?? undefined,
      modifiedTime: n.actualizadaEn ?? n.publicadaEn ?? undefined,
      section: n.seccion?.nombre,
      tags: temas,
      authors: [urlAbsoluta(`/autor/${n.autor.slug}`)],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitulo,
      description: socialDescripcion,
      images: imagen?.map((i) => ({ url: i.url, alt: i.alt })),
    },
  };
}

/** Metadatos de páginas que no son nota (listados, páginas fijas). */
export function metadatosPagina(opciones: { titulo: string; descripcion: string; ruta: string; medio: string; indexar?: boolean }): Metadata {
  const url = urlAbsoluta(opciones.ruta);
  return {
    title: { absolute: `${opciones.titulo} | ${opciones.medio}` },
    description: opciones.descripcion,
    alternates: { canonical: url },
    robots: opciones.indexar === false ? { index: false, follow: true } : { index: true, follow: true, "max-image-preview": "large" },
    openGraph: {
      type: "website",
      locale: "es_MX",
      siteName: opciones.medio,
      title: opciones.titulo,
      description: opciones.descripcion,
      url,
    },
    twitter: { card: "summary_large_image", title: opciones.titulo, description: opciones.descripcion },
  };
}
