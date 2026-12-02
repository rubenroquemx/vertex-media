"use server";

import { redirect } from "next/navigation";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { auditar } from "@/server/auditoria";
import { exigir } from "@/server/permisos";
import { invalidarPortal } from "@/server/portal/cache";
import { esquemaPortada, guardarConfigPortada, MAX_ESENCIAL } from "@/server/portal/portada";

/** Guarda qué nota va en cada espacio de la portada (SPEC 10). Solo EDITOR y ADMIN. */
export async function guardarPortada(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "portada.administrar");
  const texto = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" ? v : "";
  };
  const esencial = Array.from({ length: MAX_ESENCIAL }, (_, i) => ({ id: texto(`esencial_${i}`), linea: texto(`linea_${i}`) })).filter(
    (e) => e.id,
  );
  const r = esquemaPortada.safeParse({
    principalId: texto("principalId") || null,
    // Sin repetir notas en Lo esencial.
    esencial: esencial.filter((e, i) => esencial.findIndex((x) => x.id === e.id) === i),
    enVivo: { activo: formData.get("enVivo_activo") === "on", texto: texto("enVivo_texto"), enlace: texto("enVivo_enlace") },
  });
  if (!r.success) redirect(`/admin/portada?error=${encodeURIComponent(r.error.issues[0]?.message ?? "Revisa los datos.")}`);
  await guardarConfigPortada(r.data);
  await auditar({ accion: "portada.cambiada", userId: s.usuario.id, entidad: "Setting", detalles: { principal: r.data.principalId, esencial: r.data.esencial.length, enVivo: r.data.enVivo.activo } });
  invalidarPortal();
  redirect("/admin/portada?guardado=1");
}
