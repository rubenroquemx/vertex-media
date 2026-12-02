import "server-only";
import type { DatosPlantilla } from "@/components/nota/PlantillaNota";
import {
  notaNewsArticle,
  migas,
  verificaciones,
  type DatosMedio,
  type Json,
} from "@/lib/seo/jsonld";
import { env } from "@/server/env";
import type { DatosSitio } from "./sitio";

/** Datos del medio para el JSON-LD (12.3). Logo: el ícono provisional (D47) hasta tener el SVG. */
export function datosMedio(sitio: DatosSitio): DatosMedio {
  return {
    sitio: env().SITE_URL,
    nombre: sitio.nombre,
    logo: "/apple-icon.png",
    redes: Object.values(sitio.redes).filter(
      (u): u is string => typeof u === "string",
    ),
  };
}

/** NewsArticle, migas y, en verificaciones, ClaimReview de una nota publicada. */
export function jsonLdNota(
  sitio: DatosSitio,
  n: DatosPlantilla,
  imagenes: string[],
): Json[] {
  if (!n.ruta || !n.publicadaEn) return [];
  const medio = datosMedio(sitio);
  const datos = {
    ruta: n.ruta,
    titular: n.titular,
    descripcion: n.seo?.descripcion?.trim() || n.bajada || n.titular,
    publicadaEn: n.publicadaEn,
    actualizadaEn: n.actualizadaEn,
    imagenes,
    autor: {
      nombre: n.autor.nombre,
      ruta: `/autor/${n.autor.slug}`,
      cargo: n.autor.cargo,
    },
    seccion: n.seccion?.nombre ?? null,
    palabras: n.seo?.palabras ?? [],
    tipo: n.tipo,
    cuerpo: n.cuerpo,
  };
  return [
    notaNewsArticle(medio, datos),
    migas(medio.sitio, [
      { nombre: "Inicio", ruta: "/" },
      ...(n.seccion
        ? [{ nombre: n.seccion.nombre, ruta: `/${n.seccion.slug}` }]
        : []),
      { nombre: n.titular, ruta: n.ruta },
    ]),
    ...verificaciones(medio, datos),
  ];
}
