/**
 * Worker de tareas en segundo plano (SPEC 3). Fase 1:
 * - publicar las notas programadas cada minuto (SPEC 9);
 * - revisar la salud del sitio, la base de datos y Redis cada minuto y avisar a los ADMIN (13.2);
 * - avisar si hubo más de 20 inicios de sesión fallidos en una hora (13.1).
 * Si el worker se cae, el portal sigue sirviendo notas.
 */
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import nodemailer from "nodemailer";
import { parseEnv } from "@/server/env";
import { crearPrisma } from "@/server/prisma-cliente";
import { crearServicioNotas } from "@/server/notas/servicio";
import { revisarSalud, LLAVES_SALUD } from "@/server/salud";
import { alertar, resolver, type CanalesAlerta } from "@/server/alertas";
import type { Kv } from "@/server/kv";
import { firmaAviso } from "@/server/portal/aviso-interno";
import { enviarSintesis } from "@/server/boletin/servicio";
import { claveIndexNow, enviarIndexNow, ErrorIndexNow } from "@/lib/seo/indexnow";
import { colaIndexNow, urlsDe } from "@/server/indexnow-cola";

const env = parseEnv(process.env);
const prisma = crearPrisma(env.DATABASE_URL);
// BullMQ exige maxRetriesPerRequest: null en la conexión del worker.
const conexion = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 3 });

const kv: Kv = {
  get: (k) => redis.get(k),
  set: async (k, v, ttl) => void (await redis.set(k, v, "EX", ttl)),
  setSiNoExiste: async (k, v, ttl) => (await redis.set(k, v, "EX", ttl, "NX")) === "OK",
  del: async (k) => void (await redis.del(k)),
  incr: async (k, ttl) => {
    const v = await redis.incr(k);
    if (v === 1) await redis.expire(k, ttl);
    return v;
  },
};

const transporte = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
});

const canales: CanalesAlerta = {
  kv,
  correosAdmin: async () =>
    (await prisma.user.findMany({ where: { rol: "ADMIN", activo: true, deletedAt: null }, select: { email: true } })).map(
      (u) => u.email,
    ),
  enviarCorreo: async (c) => {
    try {
      await transporte.sendMail({ from: env.SMTP_FROM, to: c.para, subject: c.asunto, text: c.texto });
      return true;
    } catch {
      console.error("[worker] no se pudo enviar un correo de alerta");
      return false;
    }
  },
  telegram: env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID ? { token: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID } : undefined,
};

const auditar = async (e: { accion: string; entidad?: string; entidadId?: string; detalles?: Record<string, unknown> }) => {
  await prisma.auditLog.create({
    data: { accion: e.accion, entidad: e.entidad, entidadId: e.entidadId, detalles: e.detalles as object, canal: "SISTEMA" },
  });
};

const indexNow = colaIndexNow(redis);
const notas = crearServicioNotas({ prisma, auditar, avisarBuscadores: (rutas) => indexNow.agregar(urlsDe(env.SITE_URL, rutas)) });

/** IndexNow (14.4): manda los avisos pendientes cada minuto; si responde con error, avisa a los ADMIN (13.2). */
async function avisarIndexNow() {
  try {
    const r = await enviarIndexNow({
      cola: indexNow,
      sitio: env.SITE_URL,
      clave: claveIndexNow({ clave: env.INDEXNOW_KEY, secreto: env.SESSION_SECRET }),
    });
    if (r.enviadas) console.log(`[worker] IndexNow: ${r.enviadas} direcciones avisadas`);
    if (r.estado) await resolver(canales, "indexnow");
  } catch (e) {
    if (!(e instanceof ErrorIndexNow)) throw e;
    await alertar(canales, "indexnow", "IndexNow responde con error", e.message);
  }
}

/** Pide a la web que invalide el caché del portal (D40). Si falla, el caché vence solo en 5 minutos. */
async function avisarPortal() {
  try {
    const r = await fetch(`${env.SITE_URL.replace(/\/$/, "")}/api/interno/revalidar`, {
      method: "POST",
      headers: { "x-vertex-aviso": firmaAviso(env.SESSION_SECRET) },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) console.error(`[worker] la web no aceptó el aviso de caché (${r.status})`);
  } catch {
    console.error("[worker] no se pudo avisar a la web para renovar el caché del portal");
  }
}

async function publicarProgramadas() {
  const ids = await notas.publicarProgramadas();
  await redis.set(LLAVES_SALUD.ultimaPublicacion, String(Date.now()));
  if (ids.length) {
    console.log(`[worker] publicadas ${ids.length} notas programadas`);
    await avisarPortal();
  }
  // Una programada que se quedó sin publicar más de 2 minutos es una falla (13.2).
  const atrasadas = await prisma.article.count({
    where: { estado: "PROGRAMADA", programadaPara: { lt: new Date(Date.now() - 2 * 60_000) }, deletedAt: null },
  });
  if (atrasadas > 0) {
    await alertar(canales, "programadas", "Una nota programada no salió a su hora", `${atrasadas} nota(s) programada(s) siguen sin publicarse.`);
  } else {
    await resolver(canales, "programadas");
  }
}

async function revisar() {
  await redis.set(LLAVES_SALUD.latidoWorker, String(Date.now()));
  const s = await revisarSalud(prisma, redis);
  for (const [nombre, estado, asunto] of [
    ["db", s.baseDeDatos, "La base de datos no responde o está lenta"],
    ["redis", s.redis, "Redis no responde o está lento"],
  ] as const) {
    if (estado.ok) {
      await redis.set(LLAVES_SALUD.ultimoEstado(nombre), String(Date.now()));
      await resolver(canales, nombre);
    } else {
      await alertar(canales, nombre, asunto, `Tiempo de respuesta: ${estado.ms} ms.`);
    }
  }

  // El sitio público: /api/salud debe responder en menos de 3 s.
  const inicio = Date.now();
  const sitioOk = await fetch(`${env.SITE_URL.replace(/\/$/, "")}/api/salud`, { signal: AbortSignal.timeout(3000) })
    .then((r) => r.ok)
    .catch(() => false);
  if (sitioOk) {
    await redis.set(LLAVES_SALUD.ultimoEstado("web"), String(Date.now()));
    await resolver(canales, "web");
  } else {
    await alertar(canales, "web", "El sitio no responde", `/api/salud falló o tardó más de 3 s (${Date.now() - inicio} ms).`);
  }

  // Seguridad: más de 20 inicios de sesión fallidos en la última hora.
  const fallidos = await prisma.auditLog.count({
    where: { accion: "sesion.fallida", createdAt: { gte: new Date(Date.now() - 3600_000) } },
  });
  if (fallidos > 20) {
    await alertar(canales, "login-fallidos", "Muchos inicios de sesión fallidos", `${fallidos} intentos fallidos en la última hora.`);
  }

  // Colas: más de 50 trabajos esperando.
  const espera = await cola.getWaitingCount();
  if (espera > 50) await alertar(canales, "colas", "Hay muchos trabajos en espera", `${espera} trabajos esperando.`);
}

/** "La síntesis de las 7:00" (16.2): de lunes a viernes; se puede apagar con BOLETIN_ENVIO=false (staging). */
async function boletin() {
  if (!env.BOLETIN_ENVIO) return;
  const nombre = await prisma.setting.findUnique({ where: { clave: "nombreMedio" } });
  const r = await enviarSintesis({
    db: prisma,
    secreto: env.SESSION_SECRET,
    medio: typeof nombre?.valor === "string" ? nombre.valor : "Vertex",
    url: (ruta) => `${env.SITE_URL.replace(/\/$/, "")}${ruta}`,
    enviar: async (c) => {
      try {
        await transporte.sendMail({ from: env.SMTP_FROM, to: c.para, subject: c.asunto, text: c.texto, headers: c.cabeceras });
        return true;
      } catch {
        console.error("[worker] no se pudo enviar un boletín");
        return false;
      }
    },
  });
  console.log(`[worker] boletín: ${r.enviados} enviados${r.omitido ? ` (${r.omitido})` : ""}`);
}

const NOMBRE_COLA = "sistema";
const cola = new Queue(NOMBRE_COLA, { connection: conexion });

async function iniciar() {
  // Tareas repetidas cada minuto (idempotentes por su id fijo).
  await cola.upsertJobScheduler("publicar-programadas", { every: 60_000 }, { name: "publicar-programadas" });
  await cola.upsertJobScheduler("revisar-salud", { every: 60_000 }, { name: "revisar-salud" });
  await cola.upsertJobScheduler("indexnow", { every: 60_000 }, { name: "indexnow" });
  await cola.upsertJobScheduler("boletin-7am", { pattern: "0 7 * * 1-5", tz: "America/Mexico_City" }, { name: "boletin" });

  const worker = new Worker(
    NOMBRE_COLA,
    async (job) => {
      if (job.name === "publicar-programadas") return publicarProgramadas();
      if (job.name === "revisar-salud") return revisar();
      if (job.name === "boletin") return boletin();
      if (job.name === "indexnow") return avisarIndexNow();
    },
    { connection: conexion, concurrency: 1 },
  );
  worker.on("failed", (job, err) => console.error(`[worker] falló ${job?.name}:`, err.message));
  console.log("[worker] listo: notas programadas y salud cada minuto");

  const cerrar = async () => {
    await worker.close();
    await cola.close();
    await prisma.$disconnect();
    redis.disconnect();
    conexion.disconnect();
    process.exit(0);
  };
  process.on("SIGTERM", cerrar);
  process.on("SIGINT", cerrar);
}

void iniciar();
