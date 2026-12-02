import { leerAjuste } from "@/server/portal/sitio";

/** /ads.txt (10.6): lo pide AdSense; se edita en Ajustes. Vacío si no hay anuncios de Google. */
export async function GET() {
  const v = await leerAjuste("adsTxt").catch(() => null);
  return new Response(typeof v === "string" ? v : "", {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

// Se genera en cada solicitud: la construcción (Docker) no tiene variables de entorno ni base de datos.
export const dynamic = "force-dynamic";
