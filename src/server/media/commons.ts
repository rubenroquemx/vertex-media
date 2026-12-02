import "server-only";
import { z } from "zod";
import { env } from "@/server/env";
import { soloTexto } from "@/server/seguridad/limpiar";
import { TAMANO_MAXIMO } from "./procesar";

/**
 * Wikimedia Commons (SPEC 12.6, alternativa 3): retratos y lugares con licencia libre. El sistema busca, muestra
 * solo licencias que permiten reutilizar, y al importar copia autor, licencia y enlace al crédito.
 * Las descargas solo van a los servidores de imágenes de Wikimedia por https (13.1, SSRF), con tiempo y tamaño máximos.
 */

const API = "https://commons.wikimedia.org/w/api.php";
/** Únicos servidores de los que se descargan imágenes de Commons. */
export const HOSTS_IMAGENES = new Set(["upload.wikimedia.org", "thumb.wikimedia.org"]);

/** Licencias que permiten reutilizar con crédito. Nunca "fair use" ni "todos los derechos reservados". */
export function licenciaLibre(nombre: string | null | undefined): boolean {
  if (!nombre) return false;
  return /^(cc0|cc[ -]by(-sa)?[ -]\d(\.\d)?|public domain|pd\b|pd-)/i.test(nombre.trim());
}

function agente() {
  // Wikimedia pide identificar al cliente; sin datos personales.
  return `VertexMedia/1.0 (+${env().SITE_URL})`;
}

const esquemaRespuesta = z.object({
  query: z
    .object({
      pages: z.record(
        z.string(),
        z.object({
          pageid: z.number(),
          title: z.string(),
          imageinfo: z
            .array(
              z.object({
                url: z.string(),
                descriptionurl: z.string(),
                thumburl: z.string().optional(),
                width: z.number(),
                height: z.number(),
                mime: z.string().optional(),
                extmetadata: z.record(z.string(), z.object({ value: z.unknown() }).loose()).optional(),
              }),
            )
            .optional(),
        }),
      ),
    })
    .optional(),
});

export interface ImagenCommons {
  pageid: number;
  titulo: string;
  miniatura: string;
  imagen: string;
  pagina: string;
  ancho: number;
  alto: number;
  autor: string;
  licencia: string;
  descripcion: string;
}

const valor = (m: Record<string, { value: unknown }> | undefined, k: string) => {
  const v = m?.[k]?.value;
  return typeof v === "string" ? soloTexto(v).replace(/\s+/g, " ").trim() : "";
};

type PaginaCommons = NonNullable<z.infer<typeof esquemaRespuesta>["query"]>["pages"][string];

function aImagen(p: PaginaCommons): ImagenCommons | null {
  const ii = p.imageinfo?.[0];
  if (!ii) return null;
  const licencia = valor(ii.extmetadata, "LicenseShortName");
  if (!licenciaLibre(licencia)) return null;
  if (!/^image\/(jpeg|png|webp)$/.test(ii.mime ?? "")) return null;
  return {
    pageid: p.pageid,
    titulo: p.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, ""),
    miniatura: ii.thumburl ?? ii.url,
    imagen: ii.thumburl ?? ii.url,
    pagina: ii.descriptionurl,
    ancho: ii.width,
    alto: ii.height,
    autor: valor(ii.extmetadata, "Artist").slice(0, 120) || "Autor en Wikimedia Commons",
    licencia,
    descripcion: valor(ii.extmetadata, "ImageDescription").slice(0, 300),
  };
}

async function consultar(parametros: Record<string, string>) {
  const url = new URL(API);
  for (const [k, v] of Object.entries({ ...parametros, format: "json", formatversion: "1", origin: "*" })) url.searchParams.set(k, v);
  const r = await fetch(url, { headers: { "User-Agent": agente(), Accept: "application/json" }, signal: AbortSignal.timeout(10_000), redirect: "error" });
  if (!r.ok) throw new Error("Wikimedia Commons no respondió.");
  return esquemaRespuesta.parse(await r.json());
}

const INFO = { prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "2400", iiextmetadatafilter: "LicenseShortName|Artist|ImageDescription" };

export async function buscarEnCommons(texto: string): Promise<ImagenCommons[]> {
  const q = texto.trim().slice(0, 100);
  if (q.length < 2) return [];
  const d = await consultar({ action: "query", generator: "search", gsrsearch: `${q} filetype:bitmap`, gsrnamespace: "6", gsrlimit: "20", ...INFO });
  return Object.values(d.query?.pages ?? {})
    .map(aImagen)
    .filter((x): x is ImagenCommons => Boolean(x) && x!.ancho >= 800)
    .slice(0, 12);
}

/** Vuelve a pedir los datos a Commons (no se confía en lo que manda el navegador) y descarga la imagen. */
export async function descargarDeCommons(pageid: number): Promise<{ info: ImagenCommons; archivo: Buffer }> {
  const d = await consultar({ action: "query", pageids: String(pageid), ...INFO });
  const p = Object.values(d.query?.pages ?? {})[0];
  const info = p ? aImagen(p) : null;
  if (!info) throw new Error("Esa imagen no tiene una licencia libre o ya no existe.");
  const url = new URL(info.imagen);
  if (url.protocol !== "https:" || !HOSTS_IMAGENES.has(url.hostname)) throw new Error("Dirección de imagen no permitida.");
  const r = await fetch(url, { headers: { "User-Agent": agente() }, signal: AbortSignal.timeout(15_000), redirect: "error" });
  if (!r.ok || !r.body) throw new Error("No se pudo descargar la imagen de Commons.");
  const largo = Number(r.headers.get("content-length") ?? 0);
  if (largo > TAMANO_MAXIMO) throw new Error("La imagen de Commons pesa más de 10 MB.");
  // Se lee por partes para cortar si pasa del máximo aunque el servidor no diga el tamaño.
  const partes: Uint8Array[] = [];
  let total = 0;
  for await (const parte of r.body as unknown as AsyncIterable<Uint8Array>) {
    total += parte.byteLength;
    if (total > TAMANO_MAXIMO) throw new Error("La imagen de Commons pesa más de 10 MB.");
    partes.push(parte);
  }
  return { info, archivo: Buffer.concat(partes) };
}

/** Crédito automático (12.6): autor, licencia y origen. */
export function creditoCommons(info: Pick<ImagenCommons, "autor" | "licencia">): string {
  return `Foto: ${info.autor} · ${info.licencia} · Wikimedia Commons`.slice(0, 200);
}
