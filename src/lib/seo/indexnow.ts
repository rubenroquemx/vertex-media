import { createHmac } from "node:crypto";

/**
 * IndexNow (14.4): avisa a Bing y a los buscadores compatibles cada vez que una nota se publica, se actualiza o
 * se retira. La clave sale de INDEXNOW_KEY o, si no existe, de SESSION_SECRET (HMAC): no hay que configurar nada.
 * El archivo de la clave vive en /indexnow.txt (keyLocation), que cubre todo el sitio.
 */

export const LLAVE_PENDIENTES = "indexnow:pendientes";
export const ENDPOINT_INDEXNOW = "https://api.indexnow.org/indexnow";
export const MAX_URLS = 10_000;

export function claveIndexNow(opciones: { clave?: string; secreto: string }): string {
  return opciones.clave ?? createHmac("sha256", opciones.secreto).update("indexnow").digest("hex").slice(0, 32);
}

export function cuerpoIndexNow(sitio: string, clave: string, urls: string[]) {
  const base = new URL(sitio);
  return {
    host: base.host,
    key: clave,
    keyLocation: `${base.origin}/indexnow.txt`,
    // Solo direcciones del propio portal, sin repetir.
    urlList: [...new Set(urls)].filter((u) => {
      try {
        return new URL(u).host === base.host;
      } catch {
        return false;
      }
    }),
  };
}

export interface ColaIndexNow {
  agregar(urls: string[]): Promise<void>;
  sacar(max: number): Promise<string[]>;
}

/** Envía lo pendiente. Si el buscador responde con error, las direcciones vuelven a la cola y se reporta. */
export async function enviarIndexNow(opciones: {
  cola: ColaIndexNow;
  sitio: string;
  clave: string;
  fetch?: typeof fetch;
}): Promise<{ enviadas: number; estado: number | null }> {
  const urls = await opciones.cola.sacar(MAX_URLS);
  if (!urls.length) return { enviadas: 0, estado: null };
  // En desarrollo (localhost) no se avisa a nadie: los buscadores no pueden leer esas direcciones.
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(opciones.sitio).hostname)) return { enviadas: 0, estado: null };
  const cuerpo = cuerpoIndexNow(opciones.sitio, opciones.clave, urls);
  if (!cuerpo.urlList.length) return { enviadas: 0, estado: null };
  let estado: number | null = null;
  try {
    const r = await (opciones.fetch ?? fetch)(ENDPOINT_INDEXNOW, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(10_000),
    });
    estado = r.status;
  } catch {
    estado = null;
  }
  // 200 y 202 son éxito; 429 (demasiadas) y fallas de red se reintentan en el siguiente minuto.
  if (estado === 200 || estado === 202) return { enviadas: cuerpo.urlList.length, estado };
  if (estado === null || estado === 429 || estado >= 500) await opciones.cola.agregar(cuerpo.urlList);
  throw new ErrorIndexNow(estado);
}

export class ErrorIndexNow extends Error {
  constructor(readonly estado: number | null) {
    super(estado === null ? "IndexNow no respondió." : `IndexNow respondió ${estado}.`);
    this.name = "ErrorIndexNow";
  }
}
