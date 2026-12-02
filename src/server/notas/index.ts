import "server-only";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db";
import { auditar, type AccionAuditoria } from "@/server/auditoria";
import { perezoso } from "@/server/perezoso";
import { crearServicioNotas } from "./servicio";
import { env } from "@/server/env";
import { redis } from "@/server/redis";
import { colaIndexNow, urlsDe } from "@/server/indexnow-cola";

export const notas = perezoso(() =>
  crearServicioNotas({
    prisma,
    auditar: (e) => auditar({ ...e, accion: e.accion as AccionAuditoria }),
    alPublicar: (rutas) => {
      for (const r of rutas) revalidatePath(r);
    },
    avisarBuscadores: (rutas) => colaIndexNow(redis).agregar(urlsDe(env().SITE_URL, rutas)),
  }),
);
