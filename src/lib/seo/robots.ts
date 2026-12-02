/** robots.txt (12.3; 15: /admin fuera de los buscadores). Función pura para probarla. */
export function textoRobots(sitio: string): string {
  const base = sitio.replace(/\/$/, "");
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /api/",
    "Disallow: /buscar",
    "",
    `Sitemap: ${base}/sitemap.xml`,
    `Sitemap: ${base}/sitemap-news.xml`,
    "",
  ].join("\n");
}
