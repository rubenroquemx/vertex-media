import "server-only";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import type { NodoTipTap } from "@/lib/notas/documento";
import { enlaceSeguro } from "@/lib/notas/urls";
import { prisma } from "@/server/db";
import { soloTexto } from "@/server/seguridad/limpiar";
import { enCache } from "./cache";
import { directorio } from "./listados";
import { aTarjeta, PUBLICADAS, SELECT_TARJETA, type Tarjeta } from "./tarjetas";

/**
 * Portada (SPEC 10): lo único configurable desde el panel es qué nota va en cada espacio. Aquí: la nota
 * principal, "Lo esencial hoy" (hasta 5, con su línea corta) y la franja "En vivo". El resto sale solo:
 * Lo último, Verificamos, Opinión y Entiende el tema por tipo de nota.
 */

export const CLAVE_PORTADA = "portada";
export const MAX_ESENCIAL = 5;

const enlace = z
  .string()
  .trim()
  .max(500)
  .refine((u) => u === "" || (enlaceSeguro(u) !== null && !u.startsWith("mailto:")), "Usa una dirección del portal o https://…");

export const esquemaPortada = z.object({
  principalId: z.uuid().nullable().default(null),
  esencial: z
    .array(z.object({ id: z.uuid(), linea: z.string().trim().max(120).transform((v) => soloTexto(v)).default("") }))
    .max(MAX_ESENCIAL)
    .default([]),
  enVivo: z
    .object({
      activo: z.boolean().default(false),
      texto: z.string().trim().max(140).transform((v) => soloTexto(v)).default(""),
      enlace: enlace.default(""),
    })
    .default({ activo: false, texto: "", enlace: "" }),
});

export type ConfigPortada = z.infer<typeof esquemaPortada>;

export async function leerConfigPortada(db: PrismaClient = prisma): Promise<ConfigPortada> {
  const s = await db.setting.findFirst({ where: { clave: CLAVE_PORTADA, deletedAt: null }, select: { valor: true } });
  const r = esquemaPortada.safeParse(s?.valor ?? {});
  return r.success ? r.data : esquemaPortada.parse({});
}

export async function guardarConfigPortada(config: ConfigPortada, db: PrismaClient = prisma) {
  await db.setting.upsert({
    where: { clave: CLAVE_PORTADA },
    update: { valor: config as object, deletedAt: null },
    create: { clave: CLAVE_PORTADA, valor: config as object },
  });
}

/** Veredicto y declaración de la primera caja de verificación del cuerpo (para el módulo Verificamos). */
export function verificacionDe(cuerpo: unknown): { veredicto: "VERDADERO" | "ENGANOSO" | "FALSO"; declaracion: string } | null {
  let r: { veredicto: "VERDADERO" | "ENGANOSO" | "FALSO"; declaracion: string } | null = null;
  const buscar = (n: NodoTipTap) => {
    if (r) return;
    if (n.type === "cajaVerificacion") {
      const v = n.attrs?.veredicto;
      const d = n.attrs?.declaracion;
      if ((v === "VERDADERO" || v === "ENGANOSO" || v === "FALSO") && typeof d === "string") r = { veredicto: v, declaracion: d };
      return;
    }
    n.content?.forEach(buscar);
  };
  if (cuerpo && typeof cuerpo === "object") buscar(cuerpo as NodoTipTap);
  return r;
}

export interface DatosPortada {
  enVivo: ConfigPortada["enVivo"] | null;
  principal: Tarjeta | null;
  esencial: Array<{ nota: Tarjeta; linea: string }>;
  ultimas: Tarjeta[];
  verificamos: Array<{ nota: Tarjeta; veredicto: "VERDADERO" | "ENGANOSO" | "FALSO" | null; declaracion: string | null }>;
  opinion: Tarjeta[];
  entiende: Tarjeta[];
  personas: Awaited<ReturnType<typeof directorio>>;
}

export async function cargarPortada(db: PrismaClient = prisma, personas?: DatosPortada["personas"]): Promise<DatosPortada> {
  const config = await leerConfigPortada(db);
  const elegidos = [config.principalId, ...config.esencial.map((e) => e.id)].filter((x): x is string => Boolean(x));
  const [porId, ultimas, verif, opinion, entiende] = await Promise.all([
    elegidos.length
      ? db.article.findMany({ where: { ...PUBLICADAS, id: { in: elegidos } }, select: SELECT_TARJETA })
      : Promise.resolve([]),
    db.article.findMany({ where: PUBLICADAS, orderBy: { publicadaEn: "desc" }, take: 14, select: SELECT_TARJETA }),
    db.article.findMany({
      where: { ...PUBLICADAS, tipo: "VERIFICACION" },
      orderBy: { publicadaEn: "desc" },
      take: 3,
      select: { ...SELECT_TARJETA, cuerpo: true },
    }),
    db.article.findMany({ where: { ...PUBLICADAS, tipo: "OPINION" }, orderBy: { publicadaEn: "desc" }, take: 3, select: SELECT_TARJETA }),
    db.article.findMany({ where: { ...PUBLICADAS, tipo: "ANALISIS" }, orderBy: { publicadaEn: "desc" }, take: 3, select: SELECT_TARJETA }),
  ]);
  const mapa = new Map(porId.map((n) => [n.id, aTarjeta(n)]));
  const recientes = ultimas.map(aTarjeta);
  // Si la nota elegida ya no está publicada (se retiró), se usa la más reciente.
  const principal = (config.principalId && mapa.get(config.principalId)) || recientes[0] || null;
  let esencial = config.esencial.flatMap((e) => (mapa.has(e.id) ? [{ nota: mapa.get(e.id)!, linea: e.linea || mapa.get(e.id)!.titular }] : []));
  if (!esencial.length) {
    esencial = recientes.filter((n) => n.id !== principal?.id).slice(0, MAX_ESENCIAL).map((nota) => ({ nota, linea: nota.titular }));
  }
  return {
    enVivo: config.enVivo.activo && config.enVivo.texto ? config.enVivo : null,
    principal,
    esencial,
    ultimas: recientes.filter((n) => n.id !== principal?.id).slice(0, 12),
    verificamos: verif.map((v) => {
      const caja = verificacionDe(v.cuerpo);
      return { nota: aTarjeta(v), veredicto: caja?.veredicto ?? null, declaracion: caja?.declaracion ?? null };
    }),
    opinion: opinion.map(aTarjeta),
    entiende: entiende.map(aTarjeta),
    personas: personas ?? (await directorio()).filter((p) => p.tipo === "PERSONA").sort((a, b) => b.notas - a.notas).slice(0, 6),
  };
}

export const datosPortada = enCache(() => cargarPortada(), "portada", 120);
