import { NextResponse } from "next/server";
import { z } from "zod";
import { LIMITES } from "@/server/seguridad/limites";
import { dentroDelLimite, mismoOrigen } from "@/server/portal/lector";
import { PUNTOS, registrarInteraccion, registrarVista } from "@/server/portal/lecturas";

/** Eventos de lectura del portal (navigator.sendBeacon): vistas y clics en puntos de interacción (10.1). */
const esquema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("vista"), nota: z.uuid() }),
  z.object({ t: z.literal("clic"), punto: z.enum(PUNTOS), nota: z.uuid().nullable().optional() }),
]);

const sinContenido = () => new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!mismoOrigen(request)) return sinContenido();
  const texto = await request.text();
  if (texto.length > 500) return sinContenido();
  let datos: z.infer<typeof esquema>;
  try {
    datos = esquema.parse(JSON.parse(texto));
  } catch {
    return sinContenido();
  }
  if (!(await dentroDelLimite(request.headers, LIMITES.evento))) return sinContenido();
  try {
    if (datos.t === "vista") await registrarVista(datos.nota);
    else await registrarInteraccion(datos.punto, datos.nota ?? null);
  } catch {
    // Si Redis no responde, el evento se pierde; el lector no se entera.
  }
  return sinContenido();
}
