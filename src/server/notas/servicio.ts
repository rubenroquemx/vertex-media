import { z } from "zod";
import type { Prisma, PrismaClient, Rol } from "@/generated/prisma/client";
import { Cobertura, TipoNota } from "@/generated/prisma/enums";
import { esquemaDocumento, textoPlano, tiempoLectura, type NodoTipTap } from "@/lib/notas/documento";
import { checklistAprobado, revisarChecklist, type PuntoChecklist } from "@/lib/notas/checklist";
import { slugDisponible, slugNota } from "@/lib/slug";
import { soloTexto } from "@/server/seguridad/limpiar";
import { exigir, PermisoDenegado, puede, puedeEditarNota } from "@/server/permisos";

/**
 * Notas: guardado, estados, revisiones, publicación, programación, retiro y correcciones (SPEC 9).
 * Toda acción revisa permisos aquí, en el servidor, aunque el panel ya oculte el botón.
 */

export interface Actor {
  id: string;
  rol: Rol;
}

export interface DependenciasNotas {
  prisma: PrismaClient;
  auditar: (e: { accion: string; userId?: string | null; entidad?: string; entidadId?: string; detalles?: Record<string, unknown> }) => Promise<void>;
  /** Avisa al portal que una ruta cambió (revalidar caché). */
  alPublicar?: (rutas: string[]) => Promise<void> | void;
  ahora?: () => Date;
}

export class ErrorNota extends Error {
  constructor(
    mensaje: string,
    readonly codigo: "no_encontrada" | "conflicto" | "checklist" | "estado" | "datos" = "datos",
    readonly checklist?: PuntoChecklist[],
  ) {
    super(mensaje);
    this.name = "ErrorNota";
  }
}

const textoCorto = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => soloTexto(v))
    .nullable()
    .optional();

export const esquemaGuardar = z.object({
  titular: z.string().max(200).transform((v) => soloTexto(v)),
  bajada: textoCorto(600),
  quePaso: textoCorto(1500),
  porQueImporta: textoCorto(1500),
  queSigue: textoCorto(1500),
  cuerpo: esquemaDocumento,
  cobertura: z.enum(Cobertura).nullable().optional(),
  tipo: z.enum(TipoNota).nullable().optional(),
  seccionId: z.uuid().nullable().optional(),
  municipioId: z.uuid().nullable().optional(),
  imagenId: z.uuid().nullable().optional(),
  tagIds: z.array(z.uuid()).max(30).default([]),
});

export type DatosGuardar = z.input<typeof esquemaGuardar>;

const INCLUIR = {
  tags: { select: { id: true } },
  imagen: true,
  seccion: { select: { slug: true } },
} satisfies Prisma.ArticleInclude;

type NotaCompleta = Prisma.ArticleGetPayload<{ include: typeof INCLUIR }>;

/** Lo que se guarda en cada revisión. */
function instantanea(n: NotaCompleta) {
  return {
    titular: n.titular,
    slug: n.slug,
    bajada: n.bajada,
    quePaso: n.quePaso,
    porQueImporta: n.porQueImporta,
    queSigue: n.queSigue,
    cuerpo: n.cuerpo,
    cobertura: n.cobertura,
    tipo: n.tipo,
    seccionId: n.seccionId,
    municipioId: n.municipioId,
    imagenId: n.imagenId,
    tagIds: n.tags.map((t) => t.id).sort(),
    estado: n.estado,
  };
}

export type Instantanea = ReturnType<typeof instantanea>;

export function rutaPublica(n: { slug: string; seccion: { slug: string } | null }): string | null {
  return n.seccion ? `/${n.seccion.slug}/${n.slug}` : null;
}

export function datosChecklist(n: NotaCompleta) {
  return revisarChecklist({
    titular: n.titular,
    bajada: n.bajada,
    quePaso: n.quePaso,
    porQueImporta: n.porQueImporta,
    queSigue: n.queSigue,
    cuerpoTexto: n.cuerpoTexto,
    cobertura: n.cobertura,
    tipo: n.tipo,
    seccionId: n.seccionId,
    numEtiquetas: n.tags.length,
    imagen: n.imagen
      ? { alt: n.imagen.alt, credito: n.imagen.credito, origen: n.imagen.origen, ancho: n.imagen.ancho }
      : null,
  });
}

export function crearServicioNotas(d: DependenciasNotas) {
  const ahora = () => d.ahora?.() ?? new Date();
  const db = d.prisma;

  async function cargar(id: string, tx: Prisma.TransactionClient | PrismaClient = db): Promise<NotaCompleta> {
    const n = await tx.article.findFirst({ where: { id, deletedAt: null }, include: INCLUIR });
    if (!n) throw new ErrorNota("La nota no existe.", "no_encontrada");
    return n;
  }

  async function siguienteRevision(tx: Prisma.TransactionClient, articleId: string) {
    const ultima = await tx.articleRevision.findFirst({
      where: { articleId },
      orderBy: { numero: "desc" },
      select: { numero: true },
    });
    return (ultima?.numero ?? 0) + 1;
  }

  async function crearRevision(
    tx: Prisma.TransactionClient,
    nota: NotaCompleta,
    actor: Actor | null,
    motivo: string,
    correccion?: string,
  ) {
    await tx.articleRevision.create({
      data: {
        articleId: nota.id,
        numero: await siguienteRevision(tx, nota.id),
        snapshot: instantanea(nota) as unknown as Prisma.InputJsonValue,
        userId: actor?.id ?? null,
        motivo,
        esCorreccionPublica: Boolean(correccion),
        textoCorreccion: correccion ?? null,
      },
    });
  }

  async function slugLibre(base: string, excluirId?: string) {
    return slugDisponible(base, async (s) =>
      Boolean(await db.article.findFirst({ where: { slug: s, NOT: excluirId ? { id: excluirId } : undefined } })),
    );
  }

  async function revalidar(rutas: Array<string | null>) {
    const validas = rutas.filter((r): r is string => Boolean(r));
    if (validas.length) await d.alPublicar?.([...validas, "/correcciones", "/"]);
  }

  return {
    cargar,

    async crear(actor: Actor): Promise<string> {
      exigir(actor.rol, "nota.crear");
      const nota = await db.article.create({
        data: { titular: "Sin título", slug: await slugLibre(`borrador-${Date.now().toString(36)}`), autorId: actor.id },
      });
      return nota.id;
    },

    /**
     * Guarda la nota. `versionEsperada` evita pisar cambios de otra persona (autoguardado).
     * Las notas ya publicadas solo se guardan a mano y eligiendo "actualización" o "corrección".
     */
    async guardar(
      actor: Actor,
      id: string,
      entrada: DatosGuardar,
      opciones: {
        versionEsperada: number;
        manual: boolean;
        motivo?: string;
        cambioPublicado?: { tipo: "actualizacion" } | { tipo: "correccion"; texto: string };
      },
    ): Promise<{ version: number; slug: string }> {
      const datos = esquemaGuardar.parse(entrada);
      const actual = await cargar(id);
      if (!puedeEditarNota(actor, actual)) throw new PermisoDenegado("No puedes editar esta nota.");
      if (actual.version !== opciones.versionEsperada) {
        throw new ErrorNota("Alguien más guardó cambios en esta nota. Recarga para ver la versión actual.", "conflicto");
      }
      const publicada = actual.estado === "PUBLICADA";
      if (publicada || actual.estado === "PROGRAMADA") {
        if (!opciones.manual) throw new ErrorNota("Las notas publicadas o programadas no se autoguardan.", "estado");
      }
      if (publicada) {
        if (!opciones.cambioPublicado) throw new ErrorNota("Elige si el cambio es una actualización o una corrección.");
        if (opciones.cambioPublicado.tipo === "correccion") {
          exigir(actor.rol, "nota.corregir");
          if (!opciones.cambioPublicado.texto.trim()) throw new ErrorNota("Explica en una línea qué se corrigió.");
        }
      }

      const doc = datos.cuerpo as NodoTipTap;
      const cuerpoTexto = textoPlano(doc);
      const titular = datos.titular.trim() || "Sin título";
      // El slug sigue al titular hasta que la nota se publica; después queda fijo (12.2).
      const yaPublicada = Boolean(actual.publicadaEn);
      const slug =
        yaPublicada || titular === "Sin título" ? actual.slug : await slugLibre(slugNota(titular), actual.id);

      const resultado = await db
        .$transaction(async (tx) => {
        const n = await tx.article.update({
          where: { id, version: opciones.versionEsperada },
          data: {
            titular,
            slug,
            bajada: datos.bajada ?? null,
            quePaso: datos.quePaso ?? null,
            porQueImporta: datos.porQueImporta ?? null,
            queSigue: datos.queSigue ?? null,
            cuerpo: doc as unknown as Prisma.InputJsonValue,
            cuerpoTexto,
            tiempoLectura: tiempoLectura(cuerpoTexto),
            cobertura: datos.cobertura ?? null,
            tipo: datos.tipo ?? null,
            seccionId: datos.seccionId ?? null,
            municipioId: datos.municipioId ?? null,
            imagenId: datos.imagenId ?? null,
            tags: { set: datos.tagIds.map((tid) => ({ id: tid })) },
            version: { increment: 1 },
            editorId: actor.id !== actual.autorId ? actor.id : actual.editorId,
            ...(publicada ? { actualizadaEn: ahora() } : {}),
          },
          include: INCLUIR,
        });
        if (opciones.manual) {
          const correccion =
            opciones.cambioPublicado?.tipo === "correccion" ? opciones.cambioPublicado.texto.trim() : undefined;
          const motivo = publicada
            ? correccion
              ? "Corrección pública"
              : "Actualización"
            : (opciones.motivo ?? "Guardado manual");
          await crearRevision(tx, n, actor, motivo, correccion);
        }
        // Cambiar la sección de una nota publicada cambia su URL: redirección 301 (DECISIONES D6).
        const antes = rutaPublica(actual);
        const despues = rutaPublica(n);
        if (yaPublicada && antes && despues && antes !== despues) {
          await tx.redirect.upsert({
            where: { origen: antes },
            update: { destino: despues, codigo: 301, deletedAt: null },
            create: { origen: antes, destino: despues, codigo: 301 },
          });
          // Si alguna redirección apuntaba a la ruta vieja, ahora apunta a la nueva (sin cadenas).
          await tx.redirect.updateMany({ where: { destino: antes }, data: { destino: despues } });
        }
        return { n, antes, despues };
        })
        .catch((e: unknown) => {
          // P2025: otra persona guardó entre la lectura y la escritura (la versión ya no coincide).
          if (typeof e === "object" && e && "code" in e && e.code === "P2025") {
            throw new ErrorNota("Alguien más guardó cambios en esta nota. Recarga para ver la versión actual.", "conflicto");
          }
          throw e;
        });

      if (opciones.cambioPublicado?.tipo === "correccion") {
        await d.auditar({ accion: "nota.correccion", userId: actor.id, entidad: "Article", entidadId: id });
      }
      if (publicada) await revalidar([resultado.antes, resultado.despues]);
      return { version: resultado.n.version, slug: resultado.n.slug };
    },

    async enviarARevision(actor: Actor, id: string) {
      exigir(actor.rol, "nota.enviar_revision");
      const n = await cargar(id);
      if (!puedeEditarNota(actor, n)) throw new PermisoDenegado();
      if (n.estado !== "BORRADOR") throw new ErrorNota("Solo un borrador se puede enviar a revisión.", "estado");
      await db.$transaction(async (tx) => {
        const act = await tx.article.update({
          where: { id },
          data: { estado: "EN_REVISION", version: { increment: 1 } },
          include: INCLUIR,
        });
        await crearRevision(tx, act, actor, "Enviada a revisión");
      });
    },

    async devolverABorrador(actor: Actor, id: string) {
      const n = await cargar(id);
      if (!puedeEditarNota(actor, n)) throw new PermisoDenegado();
      if (n.estado === "PROGRAMADA") exigir(actor.rol, "nota.programar");
      if (n.estado !== "EN_REVISION" && n.estado !== "PROGRAMADA") {
        throw new ErrorNota("Solo una nota en revisión o programada vuelve a borrador.", "estado");
      }
      await db.$transaction(async (tx) => {
        const act = await tx.article.update({
          where: { id },
          data: { estado: "BORRADOR", programadaPara: null, version: { increment: 1 } },
          include: INCLUIR,
        });
        await crearRevision(tx, act, actor, n.estado === "PROGRAMADA" ? "Programación cancelada" : "Devuelta a borrador");
      });
    },

    async publicar(actor: Actor, id: string) {
      exigir(actor.rol, "nota.publicar");
      const n = await cargar(id);
      if (!["BORRADOR", "EN_REVISION", "PROGRAMADA", "RETIRADA"].includes(n.estado)) {
        throw new ErrorNota("La nota ya está publicada.", "estado");
      }
      const checklist = datosChecklist(n);
      if (!checklistAprobado(checklist)) {
        throw new ErrorNota("La nota no cumple el checklist de publicación.", "checklist", checklist);
      }
      const t = ahora();
      const pub = await db.$transaction(async (tx) => {
        const act = await tx.article.update({
          where: { id },
          data: {
            estado: "PUBLICADA",
            publicadaEn: n.publicadaEn ?? t,
            programadaPara: null,
            retiradaEn: null,
            motivoRetiro: null,
            editorId: actor.id,
            version: { increment: 1 },
          },
          include: INCLUIR,
        });
        await crearRevision(tx, act, actor, n.estado === "RETIRADA" ? "Publicada de nuevo" : "Publicada");
        return act;
      });
      await d.auditar({ accion: "nota.publicada", userId: actor.id, entidad: "Article", entidadId: id });
      await revalidar([rutaPublica(pub)]);
    },

    async programar(actor: Actor, id: string, fecha: Date) {
      exigir(actor.rol, "nota.programar");
      const n = await cargar(id);
      if (!["BORRADOR", "EN_REVISION", "PROGRAMADA"].includes(n.estado)) {
        throw new ErrorNota("Solo se programa una nota que no está publicada.", "estado");
      }
      if (fecha.getTime() <= ahora().getTime() + 60_000) {
        throw new ErrorNota("La fecha debe ser al menos un minuto en el futuro.");
      }
      const checklist = datosChecklist(n);
      if (!checklistAprobado(checklist)) {
        throw new ErrorNota("La nota no cumple el checklist de publicación.", "checklist", checklist);
      }
      await db.$transaction(async (tx) => {
        const act = await tx.article.update({
          where: { id },
          data: { estado: "PROGRAMADA", programadaPara: fecha, editorId: actor.id, version: { increment: 1 } },
          include: INCLUIR,
        });
        await crearRevision(tx, act, actor, "Programada");
      });
      await d.auditar({
        accion: "nota.programada",
        userId: actor.id,
        entidad: "Article",
        entidadId: id,
        detalles: { programadaPara: fecha.toISOString() },
      });
    },

    /** Lo llama el worker cada minuto: publica las programadas cuya hora ya llegó. */
    async publicarProgramadas(): Promise<string[]> {
      const t = ahora();
      const pendientes = await db.article.findMany({
        where: { estado: "PROGRAMADA", programadaPara: { lte: t }, deletedAt: null },
        include: INCLUIR,
      });
      const publicadas: string[] = [];
      for (const n of pendientes) {
        const checklist = datosChecklist(n);
        if (!checklistAprobado(checklist)) {
          // Algo cambió desde que se programó: no se publica y vuelve a revisión.
          await db.article.update({ where: { id: n.id }, data: { estado: "EN_REVISION", programadaPara: null } });
          await d.auditar({
            accion: "nota.programada",
            entidad: "Article",
            entidadId: n.id,
            detalles: { resultado: "no_publicada_checklist" },
          });
          continue;
        }
        const r = await db.$transaction(async (tx) => {
          const act = await tx.article.updateMany({
            where: { id: n.id, estado: "PROGRAMADA" },
            data: { estado: "PUBLICADA", publicadaEn: n.publicadaEn ?? n.programadaPara ?? t, programadaPara: null, version: { increment: 1 } },
          });
          if (act.count !== 1) return false;
          await crearRevision(tx, await cargar(n.id, tx), null, "Publicada (programada)");
          return true;
        });
        if (r) {
          publicadas.push(n.id);
          await d.auditar({ accion: "nota.publicada", entidad: "Article", entidadId: n.id, detalles: { programada: true } });
          await revalidar([rutaPublica(n)]);
        }
      }
      return publicadas;
    },

    /** Retirar: la nota deja de verse y su URL responde 410 (SPEC 9). */
    async retirar(actor: Actor, id: string, motivo: string) {
      exigir(actor.rol, "nota.retirar");
      if (!motivo.trim()) throw new ErrorNota("Escribe el motivo del retiro.");
      const n = await cargar(id);
      if (n.estado !== "PUBLICADA") throw new ErrorNota("Solo se retira una nota publicada.", "estado");
      const act = await db.$transaction(async (tx) => {
        const a = await tx.article.update({
          where: { id },
          data: { estado: "RETIRADA", retiradaEn: ahora(), motivoRetiro: soloTexto(motivo).slice(0, 500), version: { increment: 1 } },
          include: INCLUIR,
        });
        await crearRevision(tx, a, actor, `Retirada: ${soloTexto(motivo).slice(0, 200)}`);
        return a;
      });
      await d.auditar({ accion: "nota.retirada", userId: actor.id, entidad: "Article", entidadId: id, detalles: { motivo } });
      await revalidar([rutaPublica(act)]);
    },

    async revisiones(id: string) {
      return db.articleRevision.findMany({
        where: { articleId: id },
        orderBy: { numero: "desc" },
        include: { user: { select: { nombre: true } } },
      });
    },

    /** Restaura el contenido de una revisión anterior como un guardado nuevo (no cambia el estado). */
    async restaurar(actor: Actor, id: string, numero: number) {
      const n = await cargar(id);
      if (!puedeEditarNota(actor, n)) throw new PermisoDenegado();
      if (n.estado === "PUBLICADA") exigir(actor.rol, "nota.corregir");
      const rev = await db.articleRevision.findUnique({ where: { articleId_numero: { articleId: id, numero } } });
      if (!rev) throw new ErrorNota("Esa versión no existe.", "no_encontrada");
      const s = rev.snapshot as unknown as Instantanea;
      await db.$transaction(async (tx) => {
        const act = await tx.article.update({
          where: { id },
          data: {
            titular: s.titular,
            bajada: s.bajada,
            quePaso: s.quePaso,
            porQueImporta: s.porQueImporta,
            queSigue: s.queSigue,
            cuerpo: s.cuerpo as Prisma.InputJsonValue,
            cuerpoTexto: textoPlano(s.cuerpo as unknown as NodoTipTap),
            cobertura: s.cobertura,
            tipo: s.tipo,
            seccionId: n.publicadaEn ? n.seccionId : s.seccionId,
            municipioId: s.municipioId,
            imagenId: s.imagenId,
            tags: { set: s.tagIds.map((tid) => ({ id: tid })) },
            version: { increment: 1 },
            ...(n.estado === "PUBLICADA" ? { actualizadaEn: ahora() } : {}),
          },
          include: INCLUIR,
        });
        await crearRevision(tx, act, actor, `Restaurada la versión ${numero}`);
      });
      await d.auditar({ accion: "nota.restaurada", userId: actor.id, entidad: "Article", entidadId: id, detalles: { numero } });
      if (n.estado === "PUBLICADA") await revalidar([rutaPublica(n)]);
    },

    puedePublicar: (rol: Rol) => puede(rol, "nota.publicar"),
  };
}

export type ServicioNotas = ReturnType<typeof crearServicioNotas>;

/** Diferencias campo por campo entre dos revisiones (pantalla de historial). */
export function compararInstantaneas(a: Instantanea, b: Instantanea) {
  const campos: Array<[keyof Instantanea, string]> = [
    ["titular", "Titular"],
    ["bajada", "Bajada"],
    ["quePaso", "Qué pasó"],
    ["porQueImporta", "Por qué importa"],
    ["queSigue", "Qué sigue"],
    ["cobertura", "Cobertura"],
    ["tipo", "Tipo"],
    ["seccionId", "Sección"],
    ["municipioId", "Municipio"],
    ["imagenId", "Imagen"],
    ["tagIds", "Etiquetas"],
    ["estado", "Estado"],
  ];
  const cambios: Array<{ campo: string; antes: string; despues: string }> = [];
  const texto = (v: unknown) => (Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v));
  for (const [k, nombre] of campos) {
    if (texto(a[k]) !== texto(b[k])) cambios.push({ campo: nombre, antes: texto(a[k]), despues: texto(b[k]) });
  }
  const ca = textoPlano(a.cuerpo as unknown as NodoTipTap);
  const cb = textoPlano(b.cuerpo as unknown as NodoTipTap);
  if (ca !== cb) cambios.push({ campo: "Cuerpo", antes: ca, despues: cb });
  return cambios;
}
