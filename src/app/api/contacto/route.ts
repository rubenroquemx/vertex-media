import { NextResponse } from "next/server";
import { LIMITES } from "@/server/seguridad/limites";
import { dentroDelLimite, mismoOrigen } from "@/server/portal/lector";
import { enviarContacto, esquemaContacto } from "@/server/portal/contacto";

/** Formulario de contacto (14.1), con límite de solicitudes (13.1). */
export async function POST(request: Request) {
  const noStore = { "Cache-Control": "no-store" };
  if (!mismoOrigen(request)) return NextResponse.json({ ok: false, mensaje: "Solicitud no válida." }, { status: 403, headers: noStore });
  if (!(await dentroDelLimite(request.headers, LIMITES.contacto))) {
    return NextResponse.json({ ok: false, mensaje: "Enviaste muchos mensajes. Intenta en una hora." }, { status: 429, headers: noStore });
  }
  const d = esquemaContacto.safeParse(await request.json().catch(() => null));
  if (!d.success) return NextResponse.json({ ok: false, mensaje: d.error.issues[0]?.message ?? "Revisa los datos." }, { status: 400, headers: noStore });
  const r = await enviarContacto(d.data);
  return NextResponse.json(r, { status: r.ok ? 200 : 503, headers: noStore });
}
