import { NextResponse } from "next/server";
import { LIMITES } from "@/server/seguridad/limites";
import { dentroDelLimite, huellaLector, mismoOrigen } from "@/server/portal/lector";
import { esquemaVoto, votar } from "@/server/portal/interaccion";

/** Pregunta rápida (10.1): un voto por lector; al votar se ven los resultados. */
export async function POST(request: Request) {
  const noStore = { "Cache-Control": "no-store" };
  if (!mismoOrigen(request)) return NextResponse.json({ ok: false }, { status: 403, headers: noStore });
  if (!(await dentroDelLimite(request.headers, LIMITES.voto))) {
    return NextResponse.json({ ok: false, mensaje: "Demasiados votos seguidos. Intenta más tarde." }, { status: 429, headers: noStore });
  }
  const datos = esquemaVoto.safeParse(await request.json().catch(() => null));
  if (!datos.success) return NextResponse.json({ ok: false }, { status: 400, headers: noStore });
  // La huella no cambia por día aquí: un voto por pregunta, no por día.
  const r = await votar(datos.data, huellaLector(request.headers, `voto:${datos.data.pregunta}`, "siempre"));
  return NextResponse.json(r, { status: r.ok ? 200 : 404, headers: noStore });
}
