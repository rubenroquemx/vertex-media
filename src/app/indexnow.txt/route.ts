import { claveIndexNow } from "@/lib/seo/indexnow";
import { env } from "@/server/env";

/** Archivo de la clave de IndexNow (14.4): los buscadores lo leen para confirmar que los avisos son nuestros. */
export function GET() {
  const e = env();
  return new Response(claveIndexNow({ clave: e.INDEXNOW_KEY, secreto: e.SESSION_SECRET }), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" },
  });
}
