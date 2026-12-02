import { z } from "zod";
import { textoSecurityTxt } from "@/lib/security-txt";
import { env } from "@/server/env";
import { leerAjuste } from "@/server/portal/sitio";

/** /.well-known/security.txt (13.1). El contacto es el correo de la redacción de Ajustes. */
export async function GET() {
  const correo = z.email().safeParse(await leerAjuste("correoRedaccion").catch(() => null));
  return new Response(textoSecurityTxt({ sitio: env().SITE_URL, correo: correo.success ? correo.data : null }), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" },
  });
}

// Se genera en cada solicitud: la construcción (Docker) no tiene variables de entorno ni base de datos.
export const dynamic = "force-dynamic";
