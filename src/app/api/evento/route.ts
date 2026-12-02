import { NextResponse } from "next/server";
import { z } from "zod";
import { LIMITES } from "@/server/seguridad/limites";
import { dentroDelLimite, mismoOrigen } from "@/server/portal/lector";
import { PUNTOS, registrarInteraccion, registrarVista } from "@/server/portal/lecturas";
import { registrarAnuncio } from "@/server/portal/anuncios";

/** Eventos de lectura del portal (navigator.sendBeacon): vistas y clics en puntos de interacción (10.1). */
const esquema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("vista"), nota: z.uuid() }),
  z.object({ t: z.literal("clic"), punto: z.enum(PUNTOS), nota: z.uuid().nullable().optional() }),
  // Publicidad de imagen (10.6): impresiones y clics.
  z.object({ t: z.literal("anuncio"), id: z.uuid(), accion: z.enum(["ver", "clic"]) }),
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
    else if (datos.t === "anuncio") await registrarAnuncio(datos.id, datos.accion);
    else await registrarInteraccion(datos.punto, datos.nota ?? null);
  } catch {
    // Si Redis no responde, el evento se pierde; el lector no se entera.
  }
  return sinContenido();
}
