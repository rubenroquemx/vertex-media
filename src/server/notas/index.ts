import "server-only";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { auditar, type AccionAuditoria } from "@/server/auditoria";
import { perezoso } from "@/server/perezoso";
import { crearServicioNotas } from "./servicio";

export const notas = perezoso(() =>
  crearServicioNotas({
    prisma,
    auditar: (e) => auditar({ ...e, accion: e.accion as AccionAuditoria }),
    alPublicar: (rutas) => {
      for (const r of rutas) revalidatePath(r);
    },
  }),
);
