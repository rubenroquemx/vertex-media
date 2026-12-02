import { NextResponse } from "next/server";
import { mismoOrigen } from "@/server/portal/lector";
import { confirmar } from "@/server/boletin/servicio";
import { contextoBoletin } from "@/server/boletin/contexto";

/**
 * Confirmación (doble opt-in). Se confirma con un botón (POST) y no al abrir el enlace: los antivirus de correo
 * abren los enlaces solos y confirmarían por el lector.
 */
export async function POST(request: Request) {
  if (!mismoOrigen(request)) return new NextResponse("Solicitud no válida.", { status: 403 });
  const token = String((await request.formData().catch(() => null))?.get("token") ?? "");
  const ok = await confirmar(await contextoBoletin(), token);
  return NextResponse.redirect(new URL(ok ? "/boletin/confirmar?listo=1" : "/boletin/confirmar?error=1", request.url), 303);
}
