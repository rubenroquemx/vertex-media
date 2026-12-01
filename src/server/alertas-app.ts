import "server-only";
import { prisma } from "@/server/db";
import { env } from "@/server/env";
import { kvRedis } from "@/server/redis";
import { enviarCorreo } from "@/server/correo";
import { avisoSeguridad, type CanalesAlerta } from "@/server/alertas";

function canales(): CanalesAlerta {
  const e = env();
  return {
    kv: kvRedis,
    correosAdmin: async () =>
      (await prisma.user.findMany({ where: { rol: "ADMIN", activo: true, deletedAt: null }, select: { email: true } })).map(
        (u) => u.email,
      ),
    enviarCorreo,
    telegram: e.TELEGRAM_BOT_TOKEN && e.TELEGRAM_CHAT_ID ? { token: e.TELEGRAM_BOT_TOKEN, chatId: e.TELEGRAM_CHAT_ID } : undefined,
  };
}

/** Aviso a los ADMIN por cambio de rol, nuevo ADMIN o desactivación del doble factor (13.1). */
export function avisarSeguridad(asunto: string, texto: string) {
  return avisoSeguridad(canales(), asunto, texto);
}
