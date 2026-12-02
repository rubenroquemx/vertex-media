import { NextResponse } from "next/server";
import { LIMITES } from "@/server/seguridad/limites";
import { dentroDelLimite, mismoOrigen } from "@/server/portal/lector";
import { esquemaUtil, guardarUtil } from "@/server/portal/interaccion";

/** "¿Te fue útil?" (10.1). */
export async function POST(request: Request) {
  const noStore = { "Cache-Control": "no-store" };
  if (!mismoOrigen(request)) return NextResponse.json({ ok: false }, { status: 403, headers: noStore });
  if (!(await dentroDelLimite(request.headers, LIMITES.util))) {
    return NextResponse.json({ ok: false, mensaje: "Recibimos muchas respuestas. Intenta más tarde." }, { status: 429, headers: noStore });
  }
  const datos = esquemaUtil.safeParse(await request.json().catch(() => null));
  if (!datos.success) return NextResponse.json({ ok: false }, { status: 400, headers: noStore });
  const ok = await guardarUtil(datos.data);
  return NextResponse.json({ ok }, { status: ok ? 200 : 404, headers: noStore });
}
