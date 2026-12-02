import type { MetadataRoute } from "next";

/** Manifiesto (14.3). Ícono provisional monocromático hasta tener el logo en SVG (PLAN-FASE-2). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vertex · Política nacional y de Tabasco",
    short_name: "Vertex",
    description: "Noticias de política nacional y de Tabasco.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAFAF7",
    theme_color: "#1A1D21",
    lang: "es-MX",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
