"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { auditar } from "@/server/auditoria";
import { exigir } from "@/server/permisos";
import { invalidarPortal } from "@/server/portal/cache";
import { soloTexto } from "@/server/seguridad/limpiar";
import { urlVertexValida } from "@/lib/publicidad";

/** Avisos "Datos en Vertex" (10.7): regla → texto → enlace a la app. Solo ADMIN. */

const esquema = z.object({
  coincidencia: z.enum(["ETIQUETA", "MUNICIPIO", "SECCION"]),
  etiqueta: z.string().optional().default(""),
  municipio: z.string().optional().default(""),
  seccion: z.string().optional().default(""),
  texto: z.string().trim().min(10).max(160).transform(soloTexto),
  textoBoton: z.string().trim().min(2).max(40).transform(soloTexto),
  url: z.string().trim().max(1000).refine(urlVertexValida, "El enlace debe ir a vertexapp.org (https)."),
  prioridad: z.coerce.number().int().min(0).max(100).default(0),
});

async function admin(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "publicidad.administrar");
  return s;
}

function error(m: string): never {
  redirect(`/admin/avisos?error=${encodeURIComponent(m)}`);
}

export async function crearAviso(formData: FormData) {
  const s = await admin(formData);
  const r = esquema.safeParse(Object.fromEntries(formData));
  if (!r.success) error(r.error.issues[0]?.message ?? "Revisa los datos.");
  const d = r.data;
  const id = d.coincidencia === "ETIQUETA" ? d.etiqueta : d.coincidencia === "MUNICIPIO" ? d.municipio : d.seccion;
  if (!z.uuid().safeParse(id).success) error("Elige a qué se aplica el aviso.");
  const a = await prisma.vertexCta.create({
    data: {
      coincidencia: d.coincidencia,
      tagId: d.coincidencia === "SECCION" ? null : id,
      sectionId: d.coincidencia === "SECCION" ? id : null,
      texto: d.texto,
      textoBoton: d.textoBoton,
      url: d.url,
      prioridad: d.prioridad,
    },
  });
  await auditar({ accion: "publicidad.cambiada", userId: s.usuario.id, entidad: "VertexCta", entidadId: a.id });
  invalidarPortal();
  redirect("/admin/avisos?guardado=1");
}

export async function cambiarAviso(formData: FormData) {
  const s = await admin(formData);
  const id = z.uuid().parse(formData.get("id"));
  const accion = z.enum(["activar", "pausar", "borrar"]).parse(formData.get("accion"));
  await prisma.vertexCta.update({
    where: { id },
    data: accion === "borrar" ? { deletedAt: new Date(), activo: false } : { activo: accion === "activar" },
  });
  await auditar({ accion: "publicidad.cambiada", userId: s.usuario.id, entidad: "VertexCta", entidadId: id, detalles: { accion } });
  invalidarPortal();
  redirect("/admin/avisos");
}
