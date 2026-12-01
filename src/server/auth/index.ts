import "server-only";
import { prisma } from "@/server/db";
import { env } from "@/server/env";
import { kvRedis } from "@/server/redis";
import { enviarCorreo, urlAbsoluta } from "@/server/correo";
import { auditar, type AccionAuditoria } from "@/server/auditoria";
import { perezoso } from "@/server/perezoso";
import { crearServicioAuth } from "./servicio";

export const auth = perezoso(() =>
  crearServicioAuth({
  prisma,
  kv: kvRedis,
  claveCifrado: env().ENCRYPTION_KEY,
  enviarCorreo,
  urlAbsoluta,
  auditar: (e) => auditar({ ...e, accion: e.accion as AccionAuditoria }),
  }),
);
