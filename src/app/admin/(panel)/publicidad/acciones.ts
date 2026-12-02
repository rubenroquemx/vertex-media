"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { env } from "@/server/env";
import { auditar } from "@/server/auditoria";
import { exigir } from "@/server/permisos";
import { invalidarPortal } from "@/server/portal/cache";
import { soloTexto } from "@/server/seguridad/limpiar";
import { desdeLocalCdmx } from "@/lib/fechas";
import { leerCodigoAdsense, urlVertexValida } from "@/lib/publicidad";

/** Publicidad (10.6): solo ADMIN. Imagen con enlace, AdSense (unidad manual) o promoción de Vertex. */

async function admin(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "publicidad.administrar");
  return s;
}

const fecha = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const d = desdeLocalCdmx(v);
    if (!d) ctx.addIssue({ code: "custom", message: "Fecha no válida." });
    return d;
  });

const esquema = z.object({
  slotId: z.uuid(),
  tipo: z.enum(["IMAGEN", "ADSENSE", "VERTEX"]),
  mediaId: z.union([z.uuid(), z.literal("")]).optional(),
  urlDestino: z.string().trim().max(1000).optional().default(""),
  alt: z.string().trim().max(200).optional().default(""),
  codigo: z.string().max(5000).optional().default(""),
  version: z.enum(["TODAS", "ESCRITORIO", "MOVIL"]).default("TODAS"),
  cobertura: z.enum(["", "NACIONAL", "TABASCO"]).default(""),
  seccionesExcluidas: z.array(z.string().regex(/^[a-z0-9-]{1,120}$/)).max(30).default([]),
  inicio: fecha,
  fin: fecha,
  pagadoPor: z.string().trim().max(160).optional().default(""),
  monto: z.union([z.literal(""), z.coerce.number().min(0).max(1e9)]).optional().default(""),
});

function error(m: string): never {
  redirect(`/admin/publicidad?error=${encodeURIComponent(m)}`);
}

export async function crearAnuncio(formData: FormData) {
  const s = await admin(formData);
  const r = esquema.safeParse({ ...Object.fromEntries(formData), seccionesExcluidas: formData.getAll("seccionesExcluidas") });
  if (!r.success) error(r.error.issues[0]?.message ?? "Revisa los datos.");
  const d = r.data;
  if (d.inicio && d.fin && d.fin <= d.inicio) error("La fecha de fin debe ser después del inicio.");
  let adsenseSlot: string | null = null;
  if (d.tipo === "ADSENSE") {
    const a = leerCodigoAdsense(d.codigo, env().ADSENSE_CLIENTE);
    if ("error" in a) error(a.error);
    adsenseSlot = a.slot;
  } else {
    if (!d.mediaId) error("Sube la imagen del anuncio.");
    if (!d.alt) error("Escribe el texto alternativo de la imagen.");
    const okUrl = d.tipo === "VERTEX" ? urlVertexValida(d.urlDestino) : /^https:\/\/[^\s]+$/.test(d.urlDestino);
    if (!okUrl) error(d.tipo === "VERTEX" ? "La promoción de Vertex enlaza a vertexapp.org." : "El destino debe ser una dirección https://.");
  }
  const anuncio = await prisma.adCreative.create({
    data: {
      slotId: d.slotId,
      tipo: d.tipo,
      mediaId: d.tipo === "ADSENSE" ? null : d.mediaId || null,
      urlDestino: d.tipo === "ADSENSE" ? null : d.urlDestino,
      alt: d.tipo === "ADSENSE" ? null : soloTexto(d.alt),
      adsenseSlot,
      version: d.version,
      cobertura: d.cobertura || null,
      seccionesExcluidas: d.seccionesExcluidas,
      inicio: d.inicio,
      fin: d.fin,
      pagadoPor: d.pagadoPor ? soloTexto(d.pagadoPor) : null,
      monto: d.monto === "" ? null : d.monto,
    },
  });
  await auditar({ accion: "publicidad.cambiada", userId: s.usuario.id, entidad: "AdCreative", entidadId: anuncio.id, detalles: { creado: d.tipo } });
  invalidarPortal();
  redirect("/admin/publicidad?guardado=1");
}

export async function cambiarAnuncio(formData: FormData) {
  const s = await admin(formData);
  const id = z.uuid().parse(formData.get("id"));
  const accion = z.enum(["activar", "pausar", "borrar"]).parse(formData.get("accion"));
  await prisma.adCreative.update({
    where: { id },
    data: accion === "borrar" ? { deletedAt: new Date(), activo: false } : { activo: accion === "activar" },
  });
  await auditar({ accion: "publicidad.cambiada", userId: s.usuario.id, entidad: "AdCreative", entidadId: id, detalles: { accion } });
  invalidarPortal();
  redirect("/admin/publicidad");
}
