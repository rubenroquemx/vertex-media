import { NextResponse } from "next/server";
import { LIMITES } from "@/server/seguridad/limites";
import { dentroDelLimite, mismoOrigen } from "@/server/portal/lector";
import { alta, esquemaAlta } from "@/server/boletin/servicio";
import { contextoBoletin } from "@/server/boletin/contexto";

/**
 * Alta al boletín (16.2): JSON desde el formulario con JavaScript o formulario normal sin él.
 * Siempre la misma respuesta, exista o no el correo. Límite de solicitudes, campo trampa y tiempo mínimo (13.1).
 */
export async function POST(request: Request) {
  const esJson = (request.headers.get("content-type") ?? "").includes("application/json");
  const respuesta = (ok: boolean, mensaje: string, status = 200) =>
    esJson
      ? NextResponse.json({ ok, mensaje }, { status, headers: { "Cache-Control": "no-store" } })
      : NextResponse.redirect(new URL(ok ? "/boletin/gracias" : `/boletin?error=${encodeURIComponent(mensaje)}`, request.url), 303);

  if (!mismoOrigen(request)) return respuesta(false, "Solicitud no válida.", 403);
  if (!(await dentroDelLimite(request.headers, LIMITES.boletin))) {
    return respuesta(false, "Recibimos muchas solicitudes. Intenta en una hora.", 429);
  }
  let crudo: Record<string, unknown>;
  try {
    if (esJson) crudo = (await request.json()) as Record<string, unknown>;
    else {
      const f = await request.formData();
      crudo = { email: f.get("email"), coberturas: f.getAll("coberturas"), tema: f.get("tema") || undefined, sitio_web: f.get("sitio_web") ?? "", t: f.get("t") };
    }
  } catch {
    return respuesta(false, "Revisa los datos.", 400);
  }
  const datos = esquemaAlta.safeParse(crudo);
  if (!datos.success) return respuesta(false, datos.error.issues[0]?.message ?? "Revisa los datos.", 400);
  await alta(await contextoBoletin(), datos.data);
  return respuesta(true, "Revisa tu correo: te mandamos un enlace para confirmar.");
}
