import "server-only";

/** Respuestas XML y de texto del SEO técnico (12.3): un minuto en caché pública, el contenido ya está cacheado. */
export const respuestaXml = (xml: string, tipo = "application/xml") =>
  new Response(xml, { headers: { "Content-Type": `${tipo}; charset=utf-8`, "Cache-Control": "public, max-age=60" } });

export const noEncontrado = () => new Response("No encontrado.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
