import { NextResponse } from "next/server";
import { z } from "zod";
import { LIMITES } from "@/server/seguridad/limites";
import { dentroDelLimite } from "@/server/portal/lector";
import { sugerencias } from "@/server/portal/listados";

/** Autocompletado de la búsqueda (SPEC 10), con límite de solicitudes (13.1). */
export async function GET(request: Request) {
  const q = z.string().max(60).safeParse(new URL(request.url).searchParams.get("q") ?? "");
  const cabeceras = { "Cache-Control": "no-store" };
  if (!q.success) return NextResponse.json([], { headers: cabeceras });
  if (!(await dentroDelLimite(request.headers, LIMITES.busqueda))) return NextResponse.json([], { status: 429, headers: cabeceras });
  return NextResponse.json(await sugerencias(q.data), { headers: cabeceras });
}
