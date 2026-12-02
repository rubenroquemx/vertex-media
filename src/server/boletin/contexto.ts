import "server-only";
import { prisma } from "@/server/db";
import { env } from "@/server/env";
import { enviarCorreo, urlAbsoluta } from "@/server/correo";
import { datosSitio } from "@/server/portal/sitio";
import type { Contexto } from "./servicio";

/** Contexto del boletín para la web: base de datos, correo y direcciones absolutas. */
export async function contextoBoletin(): Promise<Contexto> {
  const sitio = await datosSitio();
  return { db: prisma, enviar: enviarCorreo, url: urlAbsoluta, medio: sitio.nombre, secreto: env().SESSION_SECRET };
}
