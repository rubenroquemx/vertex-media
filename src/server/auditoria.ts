import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { quitarSecretos } from "@/server/seguridad/limpiar";

/** Acciones registradas en la bitácora (13.1). */
export type AccionAuditoria =
  | "sesion.iniciada"
  | "sesion.fallida"
  | "sesion.cerrada"
  | "sesion.cerradas_todas"
  | "sesion.bloqueo"
  | "2fa.activado"
  | "2fa.codigo_recuperacion_usado"
  | "2fa.codigos_regenerados"
  | "password.cambiada"
  | "password.recuperacion_solicitada"
  | "password.recuperada"
  | "usuario.invitado"
  | "usuario.activado"
  | "usuario.rol_cambiado"
  | "usuario.desactivado"
  | "usuario.reactivado"
  | "nota.publicada"
  | "nota.programada"
  | "nota.retirada"
  | "nota.correccion"
  | "nota.restaurada"
  | "ajuste.cambiado"
  | "seccion.cambiada"
  | "portada.cambiada"
  | "pagina.cambiada"
  | "glosario.cambiado"
  | "publicidad.cambiada"
  | "media.subida"
  | "media.editada";

function limpiarDetalles(detalles?: Record<string, unknown>): Prisma.InputJsonValue | undefined {
  return detalles ? (quitarSecretos(detalles) as Prisma.InputJsonValue) : undefined;
}

export async function auditar(entrada: {
  accion: AccionAuditoria;
  userId?: string | null;
  entidad?: string;
  entidadId?: string;
  detalles?: Record<string, unknown>;
  canal?: "PANEL" | "MCP" | "SISTEMA";
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      accion: entrada.accion,
      userId: entrada.userId ?? null,
      entidad: entrada.entidad,
      entidadId: entrada.entidadId,
      detalles: limpiarDetalles(entrada.detalles),
      canal: entrada.canal ?? "PANEL",
    },
  });
}
