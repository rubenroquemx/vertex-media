import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { OrigenMedia } from "@/generated/prisma/enums";
import { prisma } from "@/server/db";
import { env } from "@/server/env";
import { auditar } from "@/server/auditoria";
import { soloTexto } from "@/server/seguridad/limpiar";
import { procesarImagen } from "./procesar";

export const esquemaDatosMedia = z.object({
  alt: z.string().trim().min(5, "Describe la imagen en el texto alternativo (mínimo 5 caracteres).").max(300).transform(soloTexto),
  credito: z.string().trim().min(2, "El crédito es obligatorio.").max(200).transform(soloTexto),
  pieDeFoto: z.string().trim().max(400).transform(soloTexto).optional(),
  origen: z.enum(OrigenMedia),
  licencia: z.string().trim().max(200).transform(soloTexto).optional(),
  urlOrigen: z.union([z.url({ protocol: /^https?$/ }), z.literal("")]).optional(),
});

export type DatosMedia = z.infer<typeof esquemaDatosMedia>;

export interface Variantes {
  webp: Array<{ ancho: number; ruta: string }>;
  avif: Array<{ ancho: number; ruta: string }>;
}

export function carpetaMedia(): string {
  return path.resolve(env().STORAGE_PATH, "media");
}

/** Guarda la imagen ya procesada con un nombre aleatorio (13.1) y registra sus datos. */
export async function guardarImagen(userId: string, archivo: Buffer, datos: DatosMedia) {
  const img = await procesarImagen(archivo);
  const nombre = randomBytes(16).toString("hex");
  const carpeta = path.join(carpetaMedia(), nombre);
  await mkdir(carpeta, { recursive: true });
  const variantes: Variantes = { webp: [], avif: [] };
  for (const v of img.variantes) {
    await writeFile(path.join(carpeta, `${v.ancho}.${v.formato}`), v.datos);
    variantes[v.formato].push({ ancho: v.ancho, ruta: `/media/${nombre}/${v.ancho}.${v.formato}` });
  }
  const media = await prisma.media.create({
    data: {
      archivo: nombre,
      alt: datos.alt,
      credito: datos.credito,
      pieDeFoto: datos.pieDeFoto || null,
      origen: datos.origen,
      licencia: datos.licencia || null,
      urlOrigen: datos.urlOrigen || null,
      ancho: img.ancho,
      alto: img.alto,
      variantes: variantes as unknown as object,
      subidaPorId: userId,
    },
  });
  await auditar({ accion: "media.subida", userId, entidad: "Media", entidadId: media.id });
  return media;
}

/** URL de la variante WebP más cercana al ancho pedido. */
export function urlVariante(variantes: unknown, anchoDeseado = 1200): string | null {
  const v = variantes as Partial<Variantes> | null;
  const lista = v?.webp ?? [];
  if (!lista.length) return null;
  return (lista.find((x) => x.ancho >= anchoDeseado) ?? lista.at(-1))!.ruta;
}
