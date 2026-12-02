import { NextResponse } from "next/server";
import { env } from "@/server/env";
import { avisoValido } from "@/server/portal/aviso-interno";
import { invalidarPortal } from "@/server/portal/cache";

/** El worker avisa que publicó notas programadas: se invalida el caché del portal (D40). */
export async function POST(request: Request) {
  if (!avisoValido(request.headers.get("x-vertex-aviso"), env().SESSION_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }
  invalidarPortal();
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
