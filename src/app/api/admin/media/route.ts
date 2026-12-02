import { NextResponse, type NextRequest } from "next/server";
import { sesionActual, claveCliente } from "@/server/auth/sesion-actual";
import { env } from "@/server/env";
import { origenPermitido, tokenCsrfValido } from "@/server/seguridad/csrf";
import { LIMITES, revisarLimite } from "@/server/seguridad/limites";
import { almacenRedis } from "@/server/redis";
import { puede } from "@/server/permisos";
import { esquemaDatosMediaBorrador, guardarImagen, urlVariante } from "@/server/media/servicio";
import { ImagenRechazada, TAMANO_MAXIMO } from "@/server/media/procesar";

/** Subida de imágenes del panel. Sesión, permiso, origen, token CSRF y límite de solicitudes. */
export async function POST(req: NextRequest) {
  const error = (mensaje: string, status: number) => NextResponse.json({ error: mensaje }, { status });

  if (!origenPermitido(req.headers.get("origin"), env().SITE_URL, req.headers.get("host"))) {
    return error("Solicitud no válida.", 403);
  }
  const sesion = await sesionActual();
  if (!sesion) return error("Tu sesión terminó. Vuelve a entrar.", 401);
  if (!tokenCsrfValido(req.headers.get("x-csrf"), sesion.sesionId, env().SESSION_SECRET)) {
    return error("Solicitud no válida. Recarga la página.", 403);
  }
  if (!puede(sesion.usuario.rol, "nota.crear")) return error("No tienes permiso.", 403);
  if (!(await revisarLimite(almacenRedis, LIMITES.subida, await claveCliente())).permitido) {
    return error("Subiste demasiadas imágenes. Espera unos minutos.", 429);
  }
  const largo = Number(req.headers.get("content-length") ?? 0);
  if (largo > TAMANO_MAXIMO + 64 * 1024) return error("La imagen pesa más de 10 MB.", 413);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return error("No se pudo leer el formulario.", 400);
  }
  const archivo = form.get("archivo");
  if (!(archivo instanceof File)) return error("Elige una imagen.", 400);
  if (archivo.size > TAMANO_MAXIMO) return error("La imagen pesa más de 10 MB.", 413);

  // Se sube al soltar la foto; alt y crédito pueden llegar después (D37).
  const opcional = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : undefined;
  };
  const datos = esquemaDatosMediaBorrador.safeParse({
    alt: opcional("alt"),
    credito: opcional("credito"),
    pieDeFoto: opcional("pieDeFoto"),
    origen: opcional("origen") || undefined,
    licencia: opcional("licencia"),
    urlOrigen: opcional("urlOrigen"),
  });
  if (!datos.success) return error(datos.error.issues[0]?.message ?? "Revisa los datos de la imagen.", 400);

  try {
    const media = await guardarImagen(sesion.usuario.id, Buffer.from(await archivo.arrayBuffer()), datos.data);
    return NextResponse.json({
      id: media.id,
      alt: media.alt,
      credito: media.credito,
      origen: media.origen,
      ancho: media.ancho,
      alto: media.alto,
      url: urlVariante(media.variantes, 800),
      pieDeFoto: media.pieDeFoto,
    });
  } catch (e) {
    if (e instanceof ImagenRechazada) return error(e.message, 415);
    // Solo el mensaje técnico (sharp, disco); nunca datos del usuario.
    console.error("[media] error al procesar la imagen:", e instanceof Error ? e.message : String(e));
    return error("No se pudo procesar la imagen.", 500);
  }
}
