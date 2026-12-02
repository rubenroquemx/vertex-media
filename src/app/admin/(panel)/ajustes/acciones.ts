"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { auditar } from "@/server/auditoria";
import { exigir } from "@/server/permisos";
import { invalidarPortal } from "@/server/portal/cache";
import { soloTexto } from "@/server/seguridad/limpiar";

const https = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(300)]);
const correo = z.union([z.literal(""), z.email().max(254)]);

const esquema = z.object({
  nombreMedio: z.string().trim().min(2).max(60).transform(soloTexto),
  correoRedaccion: correo,
  correoPublicidad: correo,
  canalWhatsapp: z.union([z.literal(""), z.url({ protocol: /^https$/, hostname: /(^|\.)whatsapp\.com$/ })]),
  verificacionFacebook: z.union([z.literal(""), z.string().regex(/^[A-Za-z0-9]{10,64}$/)]),
  topeBrevesPorcentaje: z.coerce.number().int().min(0).max(100),
  x: https,
  facebook: https,
  instagram: https,
  tiktok: https,
  youtube: https,
  // ads.txt (10.6): una línea por vendedor autorizado; solo texto.
  adsTxt: z.string().max(10_000).regex(/^[\x20-\x7E\r\n\t]*$/, "ads.txt solo admite texto simple."),
});

/** Ajustes del medio (nombre, contacto, redes, WhatsApp, verificación de Facebook, tope de Breves, ads.txt). */
export async function guardarAjustes(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "ajustes.administrar");
  const r = esquema.safeParse(Object.fromEntries([...formData.entries()].filter(([k]) => k !== "csrf")));
  if (!r.success) {
    const campo = String(r.error.issues[0]?.path[0] ?? "");
    redirect(`/admin/ajustes?error=${encodeURIComponent(campo)}`);
  }
  const d = r.data;
  const valores: Record<string, unknown> = {
    nombreMedio: d.nombreMedio,
    correoRedaccion: d.correoRedaccion,
    correoPublicidad: d.correoPublicidad,
    canalWhatsapp: d.canalWhatsapp,
    verificacionFacebook: d.verificacionFacebook,
    topeBrevesPorcentaje: d.topeBrevesPorcentaje,
    adsTxt: d.adsTxt.replace(/\r\n/g, "\n"),
    redes: Object.fromEntries(Object.entries({ x: d.x, facebook: d.facebook, instagram: d.instagram, tiktok: d.tiktok, youtube: d.youtube }).filter(([, v]) => v)),
  };
  for (const [clave, valor] of Object.entries(valores)) {
    await prisma.setting.upsert({ where: { clave }, update: { valor: valor as object, deletedAt: null }, create: { clave, valor: valor as object } });
  }
  await auditar({ accion: "ajuste.cambiado", userId: s.usuario.id, entidad: "Setting", detalles: { claves: Object.keys(valores) } });
  invalidarPortal();
  redirect("/admin/ajustes?guardado=1");
}
