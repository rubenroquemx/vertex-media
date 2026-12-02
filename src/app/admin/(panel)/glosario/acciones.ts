"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { auditar } from "@/server/auditoria";
import { exigir } from "@/server/permisos";
import { invalidarPortal } from "@/server/portal/cache";
import { soloTexto } from "@/server/seguridad/limpiar";
import { enlaceSeguro } from "@/lib/notas/urls";

/** Glosario emergente (SPEC 10): término, definición corta y enlace opcional. EDITOR y ADMIN. */
const esquema = z.object({
  termino: z.string().trim().min(2).max(60).transform(soloTexto),
  definicion: z.string().trim().min(10).max(400).transform(soloTexto),
  enlace: z
    .string()
    .trim()
    .max(500)
    .refine((u) => u === "" || (enlaceSeguro(u) !== null && !u.startsWith("mailto:")), "Enlace no válido.")
    .default(""),
});

async function permitir(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "glosario.administrar");
  return s;
}

export async function guardarTermino(formData: FormData) {
  const s = await permitir(formData);
  const id = formData.get("id");
  const d = esquema.safeParse({ termino: formData.get("termino"), definicion: formData.get("definicion"), enlace: formData.get("enlace") ?? "" });
  if (!d.success) redirect(`/admin/glosario?error=${encodeURIComponent(d.error.issues[0]?.message ?? "Revisa los datos.")}`);
  const datos = { termino: d.data.termino, definicion: d.data.definicion, enlace: d.data.enlace || null, deletedAt: null };
  try {
    if (typeof id === "string" && id) await prisma.glossaryTerm.update({ where: { id: z.uuid().parse(id) }, data: datos });
    else await prisma.glossaryTerm.upsert({ where: { termino: datos.termino }, update: datos, create: datos });
  } catch {
    redirect(`/admin/glosario?error=${encodeURIComponent("Ya existe ese término.")}`);
  }
  await auditar({ accion: "glosario.cambiado", userId: s.usuario.id, entidad: "GlossaryTerm", detalles: { termino: datos.termino } });
  invalidarPortal();
  redirect("/admin/glosario?guardado=1");
}

export async function borrarTermino(formData: FormData) {
  const s = await permitir(formData);
  const id = z.uuid().parse(formData.get("id"));
  // Borrado lógico; el término libera su nombre para volver a crearlo.
  const t = await prisma.glossaryTerm.update({ where: { id }, data: { deletedAt: new Date(), termino: `borrado-${id}` } });
  await auditar({ accion: "glosario.cambiado", userId: s.usuario.id, entidad: "GlossaryTerm", entidadId: t.id, detalles: { borrado: true } });
  invalidarPortal();
  redirect("/admin/glosario");
}
