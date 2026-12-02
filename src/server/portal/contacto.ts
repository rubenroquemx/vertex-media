import "server-only";
import { z } from "zod";
import { enviarCorreo } from "@/server/correo";
import { soloTexto } from "@/server/seguridad/limpiar";
import { leerAjuste } from "./sitio";

/**
 * Formulario de contacto (14.1): llega por correo a la redacción o a publicidad; no se guarda en la base
 * (lo mínimo de datos personales, 13). Campo trampa y tiempo mínimo (13.1).
 */
export const esquemaContacto = z.object({
  nombre: z.string().trim().min(2, "Escribe tu nombre.").max(120).transform(soloTexto),
  email: z.email("Escribe un correo válido.").max(254),
  tipo: z.enum(["REDACCION", "PUBLICIDAD"]).default("REDACCION"),
  mensaje: z.string().trim().min(10, "Cuéntanos un poco más (mínimo 10 caracteres).").max(3000).transform(soloTexto),
  sitio_web: z.string().max(500).optional().default(""),
  t: z.coerce.number().int().positive(),
});

export async function enviarContacto(d: z.infer<typeof esquemaContacto>, ahora = Date.now()): Promise<{ ok: boolean; mensaje: string }> {
  const gracias = { ok: true, mensaje: "Gracias. Recibimos tu mensaje y te responderemos a tu correo." };
  if (d.sitio_web || ahora - d.t < 3000) return gracias;
  const destino = await leerAjuste(d.tipo === "PUBLICIDAD" ? "correoPublicidad" : "correoRedaccion");
  if (typeof destino !== "string" || !z.email().safeParse(destino).success) {
    return { ok: false, mensaje: "El formulario todavía no está disponible. Inténtalo más tarde." };
  }
  const ok = await enviarCorreo({
    para: destino,
    asunto: `[Contacto${d.tipo === "PUBLICIDAD" ? " · Publicidad" : ""}] Mensaje de ${d.nombre}`,
    texto: `De: ${d.nombre} <${d.email}>\n\n${d.mensaje}`,
    responderA: d.email,
  });
  return ok ? gracias : { ok: false, mensaje: "No se pudo enviar. Inténtalo de nuevo en unos minutos." };
}
