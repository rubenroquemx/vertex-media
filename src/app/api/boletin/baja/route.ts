import { NextResponse } from "next/server";
import { baja } from "@/server/boletin/servicio";
import { contextoBoletin } from "@/server/boletin/contexto";
import { mismoOrigen } from "@/server/portal/lector";

/**
 * Baja en un clic (13): borra el correo. Acepta el botón de la página (POST con el token en el formulario) y la
 * baja de un clic de los programas de correo (RFC 8058: POST con el token en la dirección y
 * "List-Unsubscribe=One-Click" en el cuerpo). El token es secreto: no hace falta sesión.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const form = await request.formData().catch(() => null);
  const unClic = form?.get("List-Unsubscribe") === "One-Click";
  const token = String((unClic ? url.searchParams.get("token") : form?.get("token")) ?? "");
  // El botón de la página viene del propio sitio; la baja de un clic viene del programa de correo.
  if (!unClic && !mismoOrigen(request)) return new NextResponse("Solicitud no válida.", { status: 403 });
  const ok = await baja(await contextoBoletin(), token);
  if (unClic) return new NextResponse(null, { status: ok ? 200 : 404 });
  return NextResponse.redirect(new URL(ok ? "/boletin/baja?listo=1" : "/boletin/baja?error=1", request.url), 303);
}
