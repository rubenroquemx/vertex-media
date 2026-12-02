/**
 * Cabeceras de seguridad (13.1). Funciones puras: las usa proxy.ts y las prueban las pruebas unitarias.
 * Sin dependencias de Node para que corran en el proxy.
 */

export function generarNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Dominios que usa AdSense (10.6): solo se abren en el portal y solo si hay cuenta configurada. */
const GOOGLE_ANUNCIOS =
  "https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.gstatic.com https://*.adtrafficquality.google";

export function construirCsp(nonce: string, opciones: { dev: boolean; panel?: boolean; adsense?: boolean }): string {
  const { dev, panel = false } = opciones;
  const ads = Boolean(opciones.adsense) && !panel;
  const directivas = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // En desarrollo Next.js inyecta estilos en línea para la recarga en vivo.
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    // En el panel se ven las miniaturas de Wikimedia Commons antes de importarlas (12.6).
    `img-src 'self' blob: data:${panel ? " https://upload.wikimedia.org https://thumb.wikimedia.org" : ""}${ads ? ` ${GOOGLE_ANUNCIOS}` : ""}`,
    "font-src 'self'",
    `connect-src 'self'${ads ? ` ${GOOGLE_ANUNCIOS}` : ""}`,
    // Videos incrustados en notas (YouTube, X, Facebook).
    `frame-src https://www.youtube-nocookie.com https://www.youtube.com https://platform.twitter.com https://www.facebook.com${ads ? ` ${GOOGLE_ANUNCIOS}` : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ];
  return directivas.join("; ");
}

export function cabecerasSeguridad(opciones: { dev: boolean; esPanel: boolean }): Record<string, string> {
  const h: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
  if (!opciones.dev) h["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload";
  if (opciones.esPanel) {
    h["X-Robots-Tag"] = "noindex, nofollow";
    h["Cache-Control"] = "no-store";
  }
  return h;
}
