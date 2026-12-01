import type { Kv } from "@/server/kv";

/**
 * Alertas a los ADMIN (13.2): correo y, si está configurado, Telegram. Una misma alerta no se
 * repite más de una vez cada 30 minutos, y se avisa cuando se resuelve.
 */

export const REPETIR_CADA_SEG = 30 * 60;

export interface CanalesAlerta {
  kv: Kv;
  correosAdmin: () => Promise<string[]>;
  enviarCorreo: (c: { para: string; asunto: string; texto: string }) => Promise<boolean>;
  telegram?: { token: string; chatId: string };
  fetch?: typeof fetch;
}

async function enviarTelegram(c: CanalesAlerta, texto: string) {
  if (!c.telegram) return;
  try {
    await (c.fetch ?? fetch)(`https://api.telegram.org/bot${c.telegram.token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: c.telegram.chatId, text: texto }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    console.error("[alertas] no se pudo enviar a Telegram");
  }
}

async function notificar(c: CanalesAlerta, asunto: string, texto: string) {
  for (const para of await c.correosAdmin()) await c.enviarCorreo({ para, asunto, texto });
  await enviarTelegram(c, `${asunto}\n\n${texto}`);
}

/** Envía la alerta si no se envió en los últimos 30 minutos. Regresa true si la envió. */
export async function alertar(c: CanalesAlerta, tipo: string, asunto: string, texto: string): Promise<boolean> {
  const llave = `alerta:activa:${tipo}`;
  if (!(await c.kv.setSiNoExiste(`alerta:enviada:${tipo}`, "1", REPETIR_CADA_SEG))) {
    await c.kv.set(llave, asunto, 24 * 3600);
    return false;
  }
  await c.kv.set(llave, asunto, 24 * 3600);
  await notificar(c, `[Vertex] ${asunto}`, texto);
  return true;
}

/** Si la alerta estaba activa, avisa que ya se resolvió. */
export async function resolver(c: CanalesAlerta, tipo: string): Promise<boolean> {
  const llave = `alerta:activa:${tipo}`;
  const asunto = await c.kv.get(llave);
  if (!asunto) return false;
  await c.kv.del(llave);
  await c.kv.del(`alerta:enviada:${tipo}`);
  await notificar(c, `[Vertex] Resuelto: ${asunto}`, "El problema ya no se presenta.");
  return true;
}

/** Aviso inmediato (sin agrupar) para eventos de seguridad: cambio de rol, nuevo ADMIN (13.1). */
export async function avisoSeguridad(c: CanalesAlerta, asunto: string, texto: string) {
  await notificar(c, `[Vertex · Seguridad] ${asunto}`, texto);
}
