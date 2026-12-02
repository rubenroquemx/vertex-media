import { textoRobots } from "@/lib/seo/robots";
import { env } from "@/server/env";

/** robots.txt (12.3): fuera el panel, la API, la búsqueda y las vistas previas; con los sitemaps. */
export function GET() {
  return new Response(textoRobots(env().SITE_URL), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

// Se genera en cada solicitud: la construcción (Docker) no tiene variables de entorno ni base de datos.
export const dynamic = "force-dynamic";
