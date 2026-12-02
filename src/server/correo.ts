import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/server/env";

/**
 * Correo del portal desde boletin.vertexapp.org (13.1). En desarrollo, Mailpit atrapa todo.
 * Si el envío falla, se registra sin datos personales y no se interrumpe la acción del usuario.
 */

let transporte: Transporter | undefined;

function obtenerTransporte(): Transporter {
  if (!transporte) {
    const e = env();
    transporte = nodemailer.createTransport({
      host: e.SMTP_HOST,
      port: e.SMTP_PORT,
      secure: e.SMTP_SECURE,
      auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASS } : undefined,
    });
  }
  return transporte;
}

export interface Correo {
  para: string;
  asunto: string;
  texto: string;
  /** Cabeceras extra (List-Unsubscribe del boletín). */
  cabeceras?: Record<string, string>;
  /** Responder a (formulario de contacto). */
  responderA?: string;
}

export async function enviarCorreo(correo: Correo): Promise<boolean> {
  try {
    await obtenerTransporte().sendMail({
      from: env().SMTP_FROM,
      to: correo.para,
      subject: correo.asunto,
      headers: correo.cabeceras,
      replyTo: correo.responderA,
      text: `${correo.texto}\n\n—\nVertex Noticias · media.vertexapp.org\nEste correo se envió automáticamente; no respondas a esta dirección.`,
    });
    return true;
  } catch (error) {
    console.error("[correo] no se pudo enviar:", correo.asunto, error instanceof Error ? error.message : "error");
    return false;
  }
}

export function urlAbsoluta(ruta: string): string {
  return `${env().SITE_URL.replace(/\/$/, "")}${ruta}`;
}
