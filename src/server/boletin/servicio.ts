import { createHmac } from "node:crypto";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { generarToken, sha256 } from "@/server/crypto/tokens";
import { aLocalCdmx, formatearDia } from "@/lib/fechas";

/**
 * Boletín "La síntesis de las 7:00" (SPEC 16.2, 13): alta con doble confirmación, baja en un clic con borrado
 * real del correo, y el envío de lunes a viernes. Sin "server-only": lo usa también el worker.
 */

export const HORAS_CONFIRMACION = 48;
/** Tiempo mínimo para llenar el formulario (13.1: antispam junto con el campo trampa). */
export const MS_MINIMO_FORMULARIO = 2500;

export const esquemaAlta = z.object({
  email: z.email("Escribe un correo válido.").max(254).transform((v) => v.trim().toLowerCase()),
  coberturas: z.array(z.enum(["NACIONAL", "TABASCO"])).min(1, "Elige al menos una cobertura.").max(2),
  tema: z
    .string()
    .regex(/^[a-z0-9-]{1,120}$/)
    .optional(),
  // Campo trampa: los humanos no lo ven ni lo llenan.
  // Si viene lleno, se responde igual que a todos pero no se guarda nada.
  sitio_web: z.string().max(500).optional().default(""),
  // Momento en que se mostró el formulario (ms).
  t: z.coerce.number().int().positive(),
});

export type DatosAlta = z.infer<typeof esquemaAlta>;

export interface CorreoBoletin {
  para: string;
  asunto: string;
  texto: string;
  cabeceras?: Record<string, string>;
}

export type Enviar = (c: CorreoBoletin) => Promise<boolean>;

export interface Contexto {
  db: PrismaClient;
  enviar: Enviar;
  /** URL absoluta de una ruta del portal. */
  url: (ruta: string) => string;
  medio: string;
  /** SESSION_SECRET: deriva el token de baja de cada correo. */
  secreto: string;
  ahora?: () => Date;
}

/**
 * Token de baja estable por correo (HMAC con la clave secreta): el enlace de cualquier boletín, nuevo o viejo,
 * sigue funcionando. La base solo guarda su hash.
 */
export function tokenBajaDe(secreto: string, email: string): string {
  return createHmac("sha256", secreto).update(`boletin-baja:${email}`).digest("base64url");
}

/** true si parece un robot: llenó el campo trampa o envió demasiado rápido. Se le responde igual que a todos. */
export function pareceRobot(d: DatosAlta, ahora = Date.now()): boolean {
  return Boolean(d.sitio_web) || ahora - d.t < MS_MINIMO_FORMULARIO || d.t > ahora + 60_000;
}

/**
 * Alta: siempre la misma respuesta, exista o no el correo (no revela quién está suscrito).
 * Nuevo o sin confirmar: se manda (o se vuelve a mandar) el enlace de confirmación.
 * Ya confirmado: se suman las coberturas y el tema, sin correo.
 */
export async function alta(ctx: Contexto, d: DatosAlta): Promise<void> {
  const ahora = ctx.ahora?.() ?? new Date();
  if (pareceRobot(d, ahora.getTime())) return;
  const existente = await ctx.db.subscriber.findUnique({ where: { email: d.email } });
  const temas = d.tema ? [d.tema] : [];
  if (existente?.confirmado) {
    await ctx.db.subscriber.update({
      where: { id: existente.id },
      data: {
        coberturas: [...new Set([...existente.coberturas, ...d.coberturas])],
        temas: [...new Set([...existente.temas, ...temas])].slice(0, 50),
        deletedAt: null,
      },
    });
    return;
  }
  const token = generarToken();
  const vence = new Date(ahora.getTime() + HORAS_CONFIRMACION * 3600_000);
  if (existente) {
    await ctx.db.subscriber.update({
      where: { id: existente.id },
      data: {
        coberturas: d.coberturas,
        temas: [...new Set([...existente.temas, ...temas])].slice(0, 50),
        tokenConfirmacion: sha256(token),
        confirmacionVence: vence,
        deletedAt: null,
      },
    });
  } else {
    await ctx.db.subscriber.create({
      data: {
        email: d.email,
        coberturas: d.coberturas,
        temas,
        confirmado: false,
        tokenBaja: sha256(tokenBajaDe(ctx.secreto, d.email)),
        tokenConfirmacion: sha256(token),
        confirmacionVence: vence,
      },
    });
  }
  await ctx.enviar({
    para: d.email,
    asunto: `Confirma tu suscripción a ${ctx.medio}`,
    texto: [
      `Hola. Pediste recibir "La síntesis de las 7:00" de ${ctx.medio}, de lunes a viernes.`,
      "",
      "Para confirmar, abre este enlace (vale 48 horas):",
      ctx.url(`/boletin/confirmar?token=${token}`),
      "",
      "Si no fuiste tú, ignora este correo: no te suscribiremos.",
      `Aviso de privacidad: ${ctx.url("/aviso-de-privacidad")}`,
    ].join("\n"),
  });
}

/** Confirma con el token del correo y manda la bienvenida con su enlace de baja. */
export async function confirmar(ctx: Contexto, token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return false;
  const ahora = ctx.ahora?.() ?? new Date();
  const s = await ctx.db.subscriber.findUnique({ where: { tokenConfirmacion: sha256(token) } });
  if (!s || !s.confirmacionVence || s.confirmacionVence < ahora) return false;
  const baja = tokenBajaDe(ctx.secreto, s.email);
  await ctx.db.subscriber.update({
    where: { id: s.id },
    data: { confirmado: true, confirmadoEn: ahora, tokenConfirmacion: null, confirmacionVence: null, tokenBaja: sha256(baja) },
  });
  await ctx.enviar({
    para: s.email,
    asunto: `Listo: recibirás La síntesis de las 7:00`,
    texto: [
      `Tu suscripción a ${ctx.medio} está confirmada. El boletín llega de lunes a viernes a las 7:00.`,
      "",
      `Para darte de baja en cualquier momento: ${ctx.url(`/boletin/baja?token=${baja}`)}`,
    ].join("\n"),
    cabeceras: cabecerasBaja(ctx, baja),
  });
  return true;
}

/** Baja en un clic: se borra el correo de verdad (13: borrado real al darse de baja). */
export async function baja(ctx: Contexto, token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return false;
  const r = await ctx.db.subscriber.deleteMany({ where: { tokenBaja: sha256(token) } });
  return r.count > 0;
}

/** List-Unsubscribe de un clic (RFC 8058): Gmail y otros muestran "Cancelar suscripción". */
function cabecerasBaja(ctx: Contexto, token: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${ctx.url(`/api/boletin/baja?token=${token}`)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

// ───── La síntesis de las 7:00 ─────

interface NotaSintesis {
  titular: string;
  ruta: string;
  cobertura: "NACIONAL" | "TABASCO" | null;
  temas: string[];
}

export async function notasDelPeriodo(db: PrismaClient, desde: Date, hasta: Date): Promise<NotaSintesis[]> {
  const filas = await db.article.findMany({
    where: { estado: "PUBLICADA", deletedAt: null, publicadaEn: { gte: desde, lt: hasta }, seccion: { isNot: null } },
    orderBy: { publicadaEn: "desc" },
    take: 60,
    select: { titular: true, slug: true, cobertura: true, seccion: { select: { slug: true } }, tags: { select: { slug: true } } },
  });
  return filas.map((n) => ({ titular: n.titular, ruta: `/${n.seccion!.slug}/${n.slug}`, cobertura: n.cobertura, temas: n.tags.map((t) => t.slug) }));
}

/** Texto del boletín para un suscriptor, o null si no hay nada que contarle. */
export function armarSintesis(
  ctx: Pick<Contexto, "url" | "medio">,
  sub: { coberturas: string[]; temas: string[] },
  notas: NotaSintesis[],
  dia: Date,
  tokenBaja: string,
  nombresTemas: Map<string, string>,
): { asunto: string; texto: string } | null {
  const secciones: string[] = [];
  const usadas = new Set<string>();
  const bloque = (titulo: string, lista: NotaSintesis[]) => {
    const nuevas = lista.filter((n) => !usadas.has(n.ruta)).slice(0, 8);
    if (!nuevas.length) return;
    nuevas.forEach((n) => usadas.add(n.ruta));
    secciones.push([titulo.toUpperCase(), ...nuevas.map((n) => `• ${n.titular}\n  ${ctx.url(n.ruta)}`)].join("\n"));
  };
  if (sub.coberturas.includes("TABASCO")) bloque("◆ Tabasco", notas.filter((n) => n.cobertura === "TABASCO"));
  if (sub.coberturas.includes("NACIONAL")) bloque("● Nacional", notas.filter((n) => n.cobertura === "NACIONAL"));
  for (const t of sub.temas) bloque(`Tema que sigues: ${nombresTemas.get(t) ?? t}`, notas.filter((n) => n.temas.includes(t)));
  if (!secciones.length) return null;
  const fecha = formatearDia(dia);
  return {
    asunto: `La síntesis de las 7:00 · ${fecha.charAt(0).toUpperCase()}${fecha.slice(1)}`,
    texto: [
      `La síntesis política de las 7:00 · ${ctx.medio}`,
      "",
      ...secciones.flatMap((s) => [s, ""]),
      `Darte de baja en un clic: ${ctx.url(`/boletin/baja?token=${tokenBaja}`)}`,
      `Aviso de privacidad: ${ctx.url("/aviso-de-privacidad")}`,
    ].join("\n"),
  };
}

export const CLAVE_ULTIMO_ENVIO = "boletinUltimoEnvio";

/**
 * Envío de las 7:00 (lo llama el worker). Solo de lunes a viernes, una vez al día; con lo publicado desde el último
 * envío (máximo 3 días atrás). A cada suscriptor confirmado le llega su versión, con su propio enlace de baja.
 */
export async function enviarSintesis(ctx: Contexto): Promise<{ enviados: number; omitido?: string }> {
  const ahora = ctx.ahora?.() ?? new Date();
  const hoy = aLocalCdmx(ahora).slice(0, 10);
  const diaSemana = new Date(`${hoy}T12:00:00Z`).getUTCDay();
  if (diaSemana === 0 || diaSemana === 6) return { enviados: 0, omitido: "fin de semana" };
  const ultimo = await ctx.db.setting.findUnique({ where: { clave: CLAVE_ULTIMO_ENVIO } });
  const ultimoValor = typeof ultimo?.valor === "string" ? ultimo.valor : null;
  if (ultimoValor?.startsWith(hoy)) return { enviados: 0, omitido: "ya se envió hoy" };
  // Se marca antes de enviar: si el worker se reinicia a media tarea, no se duplica el boletín.
  await ctx.db.setting.upsert({
    where: { clave: CLAVE_ULTIMO_ENVIO },
    update: { valor: ahora.toISOString() },
    create: { clave: CLAVE_ULTIMO_ENVIO, valor: ahora.toISOString() },
  });
  const desde = new Date(Math.max(ultimoValor ? new Date(ultimoValor).getTime() : 0, ahora.getTime() - 3 * 86_400_000));
  const notas = await notasDelPeriodo(ctx.db, desde, ahora);
  if (!notas.length) return { enviados: 0, omitido: "no hay notas nuevas" };
  const temas = await ctx.db.tag.findMany({ where: { deletedAt: null }, select: { slug: true, nombre: true } });
  const nombres = new Map(temas.map((t) => [t.slug, t.nombre]));
  const subs = await ctx.db.subscriber.findMany({ where: { confirmado: true, deletedAt: null }, select: { id: true, email: true, coberturas: true, temas: true } });
  let enviados = 0;
  for (const s of subs) {
    const token = tokenBajaDe(ctx.secreto, s.email);
    const correo = armarSintesis(ctx, s, notas, ahora, token, nombres);
    if (!correo) continue;
    if (await ctx.enviar({ para: s.email, ...correo, cabeceras: cabecerasBaja(ctx, token) })) {
      enviados++;
      await ctx.db.subscriber.update({ where: { id: s.id }, data: { ultimoEnvio: ahora } });
    }
  }
  return { enviados };
}
