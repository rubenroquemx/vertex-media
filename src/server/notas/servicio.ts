import { z } from "zod";
import type { Prisma, PrismaClient, Rol } from "@/generated/prisma/client";
import { Cobertura, TipoNota } from "@/generated/prisma/enums";
import { esquemaDocumento, textoPlano, tiempoLectura, type NodoTipTap } from "@/lib/notas/documento";
import { checklistAprobado, revisarChecklist, type PuntoChecklist } from "@/lib/notas/checklist";
import { revisarSeo, SEO_SECUNDARIAS_MAX } from "@/lib/notas/seo";
import { TIPOS_BLOQUE } from "@/lib/notas/bloques";
import { esGrupo, MAX_GRUPOS, palabrasPropias } from "@/lib/notas/lectura";
import { enlaceSeguro } from "@/lib/notas/urls";
import { inicioDelDia } from "@/lib/fechas";
import { sincronizarHistoria } from "@/server/historias-sync";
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
  /** IndexNow (14.4): rutas públicas que cambiaron. Las Breves nuevas no se avisan (10.5). */
  avisarBuscadores?: (rutas: string[]) => Promise<void> | void;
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
  // La lectura de Vertex (10.4)
  impactoTabasco: z.number().int().min(1).max(5).nullable().optional(),
  impactoNacional: z.number().int().min(1).max(5).nullable().optional(),
  gruposAfectados: z
    .array(z.string().refine(esGrupo, "Grupo no válido."))
    .max(MAX_GRUPOS, `Elige máximo ${MAX_GRUPOS} grupos.`)
    .default([]),
  queFaltaSaber: textoCorto(300),
  // Bloques infográficos (10.5): se guardan aunque estén incompletos; el checklist exige que estén completos.
  bloques: z
    .array(z.looseObject({ tipo: z.enum(TIPOS_BLOQUE) }))
    .max(4, "Una nota lleva máximo 4 bloques.")
    .default([])
    .refine((b) => JSON.stringify(b).length <= 40_000, "Los bloques son demasiado largos.")
    .transform((b) => limpiarTextos(b) as typeof b),
  esBreve: z.boolean().default(false),
  metodo: textoCorto(1500),
  incluirEnHistorias: z.boolean().default(false),
  tituloCorto: textoCorto(90),
  // SEO (12.2): todo opcional; vacío = se usa el titular o la bajada.
  seoTitulo: textoCorto(120),
  seoDescripcion: textoCorto(320),
  palabraClave: textoCorto(120),
  palabrasSecundarias: z
    .array(z.string().trim().max(120).transform((v) => soloTexto(v)))
    .max(SEO_SECUNDARIAS_MAX, `Máximo ${SEO_SECUNDARIAS_MAX} palabras secundarias.`)
    .default([]),
  socialTitulo: textoCorto(200),
  socialDescripcion: textoCorto(400),
  // Pregunta rápida opcional (10.1): de 2 a 4 opciones. null la desactiva.
  pregunta: z
    .object({
      pregunta: z.string().trim().min(5, "Escribe la pregunta.").max(160).transform((v) => soloTexto(v)),
      opciones: z
        .array(z.string().trim().min(1, "Una opción está vacía.").max(60).transform((v) => soloTexto(v)))
        .min(2, "La pregunta lleva de 2 a 4 opciones.")
        .max(4, "La pregunta lleva de 2 a 4 opciones."),
    })
    .nullable()
    .optional(),
  // Fuentes al pie y su enfoque para "Cómo lo cuentan los medios" (10.4, versión manual).
  fuentes: z
    .array(
      z.object({
        id: z.uuid().optional(),
        url: z
          .string()
          .trim()
          .max(2000)
          .refine((u) => /^https?:\/\//.test(u) && enlaceSeguro(u) !== null, "La fuente necesita una dirección web válida."),
        medio: z.string().trim().min(1, "Escribe el nombre del medio.").max(120).transform((v) => soloTexto(v)),
        queDatoAporta: textoCorto(300),
        enfoque: z.enum(["FAVORABLE", "NEUTRAL", "CRITICO"]).nullable().optional(),
        justificacion: textoCorto(200),
      }),
    )
    .max(30)
    .optional(),
});

/** Limpia de HTML todo texto dentro de un JSON (bloques). */
function limpiarTextos(v: unknown): unknown {
  if (typeof v === "string") return soloTexto(v);
  if (Array.isArray(v)) return v.map(limpiarTextos);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limpiarTextos(x)]));
  return v;
}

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
    impactoTabasco: n.impactoTabasco,
    impactoNacional: n.impactoNacional,
    gruposAfectados: n.gruposAfectados,
    queFaltaSaber: n.queFaltaSaber,
    bloques: n.bloques,
    esBreve: n.esBreve,
    metodo: n.metodo,
    seoTitulo: n.seoTitulo,
    seoDescripcion: n.seoDescripcion,
    palabraClave: n.palabraClave,
    palabrasSecundarias: n.palabrasSecundarias,
    socialTitulo: n.socialTitulo,
    socialDescripcion: n.socialDescripcion,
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
    bloques: Array.isArray(n.bloques) ? n.bloques : [],
    palabrasPropias: n.palabrasPropias,
    esBreve: n.esBreve,
    queFaltaSaber: n.queFaltaSaber,
    // La canibalización solo avisa (amarillo): el servidor no la necesita para decidir si se publica.
    seo: revisarSeo({
      titular: n.titular,
      bajada: n.bajada,
      seoTitulo: n.seoTitulo,
      seoDescripcion: n.seoDescripcion,
      palabraClave: n.palabraClave,
      palabrasSecundarias: n.palabrasSecundarias,
      cuerpo: n.cuerpo as unknown as NodoTipTap,
      imagenAlt: n.imagen?.alt ?? null,
      canibalizacion: null,
    }),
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

  /** Reemplaza las fuentes de la nota: actualiza las que traen id, crea las nuevas y borra las que ya no vienen. */
  async function guardarFuentes(
    tx: Prisma.TransactionClient,
    articleId: string,
    fuentes: NonNullable<z.output<typeof esquemaGuardar>["fuentes"]>,
    actor: Actor,
  ) {
    const actuales = await tx.articleSource.findMany({ where: { articleId, deletedAt: null }, select: { id: true } });
    const conservar = new Set(fuentes.flatMap((f) => (f.id ? [f.id] : [])));
    const quitar = actuales.filter((a) => !conservar.has(a.id)).map((a) => a.id);
    if (quitar.length) await tx.articleSource.deleteMany({ where: { id: { in: quitar } } });
    const validas = new Set(actuales.map((a) => a.id));
    for (const f of fuentes) {
      const datosFuente = { url: enlaceSeguro(f.url)!, medio: f.medio, queDatoAporta: f.queDatoAporta ?? null };
      const fuente =
        f.id && validas.has(f.id)
          ? await tx.articleSource.update({ where: { id: f.id }, data: datosFuente })
          : await tx.articleSource.create({ data: { ...datosFuente, articleId } });
      if (f.enfoque) {
        const enfoque = { enfoque: f.enfoque, justificacion: f.justificacion ?? "", revisadoPorId: actor.id, deletedAt: null };
        await tx.coverageLean.upsert({
          where: { articleSourceId: fuente.id },
          update: enfoque,
          create: { ...enfoque, articleId, articleSourceId: fuente.id },
        });
      } else {
        await tx.coverageLean.deleteMany({ where: { articleSourceId: fuente.id } });
      }
    }
  }

  /** Pregunta rápida: una activa por nota. Con votos ya no cambian las opciones (los resultados dejarían de cuadrar). */
  async function guardarPregunta(
    tx: Prisma.TransactionClient,
    articleId: string,
    p: { pregunta: string; opciones: string[] } | null,
  ) {
    const actual = await tx.poll.findFirst({
      where: { articleId, activa: true, deletedAt: null },
      include: { _count: { select: { votos: true } } },
    });
    if (!p) {
      if (actual) await tx.poll.update({ where: { id: actual.id }, data: { activa: false } });
      return;
    }
    if (!actual) {
      await tx.poll.create({ data: { articleId, pregunta: p.pregunta, opciones: p.opciones } });
      return;
    }
    const mismas = JSON.stringify(actual.opciones) === JSON.stringify(p.opciones);
    if (!mismas && actual._count.votos > 0) {
      throw new ErrorNota("La pregunta rápida ya tiene votos: no se pueden cambiar sus opciones. Quítala y crea otra.");
    }
    await tx.poll.update({ where: { id: actual.id }, data: { pregunta: p.pregunta, opciones: p.opciones } });
  }

  /** Tope de Breves (10.5): máximo un porcentaje de las notas publicadas en el día (ajuste, 30% por omisión). */
  async function revisarTopeBreves(n: NotaCompleta) {
    if (!n.esBreve) return;
    const desde = inicioDelDia(ahora());
    const [ajuste, publicadasHoy, brevesHoy] = await Promise.all([
      db.setting.findFirst({ where: { clave: "topeBrevesPorcentaje", deletedAt: null }, select: { valor: true } }),
      db.article.count({ where: { estado: "PUBLICADA", publicadaEn: { gte: desde }, deletedAt: null, NOT: { id: n.id } } }),
      db.article.count({
        where: { estado: "PUBLICADA", esBreve: true, publicadaEn: { gte: desde }, deletedAt: null, NOT: { id: n.id } },
      }),
    ]);
    const tope = typeof ajuste?.valor === "number" ? ajuste.valor : 30;
    // Breves permitidas contando la que se va a publicar; la primera del día siempre pasa (DECISIONES D42).
    const permitidas = Math.max(1, Math.floor(((publicadasHoy + 1) * tope) / 100));
    if (brevesHoy + 1 > permitidas) {
      throw new ErrorNota(
        `Se llegó al tope de Breves del día (${tope}% de lo publicado). Amplía la nota a 300 palabras propias o publícala más tarde.`,
        "checklist",
      );
    }
  }

  async function revalidar(rutas: Array<string | null>, opciones: { avisar?: boolean } = {}) {
    const validas = [...new Set(rutas.filter((r): r is string => Boolean(r)))];
    if (validas.length) await d.alPublicar?.([...validas, "/correcciones", "/"]);
    if (validas.length && opciones.avisar !== false) {
      // Si la cola de avisos falla, la nota ya está publicada: no se revierte nada.
      await Promise.resolve(d.avisarBuscadores?.(validas)).catch(() => undefined);
    }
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
    ): Promise<{ version: number; slug: string; publica: boolean }> {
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
            impactoTabasco: datos.impactoTabasco ?? null,
            impactoNacional: datos.impactoNacional ?? null,
            gruposAfectados: [...new Set(datos.gruposAfectados)],
            queFaltaSaber: datos.queFaltaSaber ?? null,
            bloques: datos.bloques as Prisma.InputJsonValue,
            palabrasPropias: palabrasPropias(doc),
            esBreve: datos.esBreve,
            metodo: datos.metodo ?? null,
            incluirEnHistorias: datos.incluirEnHistorias,
            tituloCorto: datos.tituloCorto ?? null,
            seoTitulo: datos.seoTitulo || null,
            seoDescripcion: datos.seoDescripcion || null,
            palabraClave: datos.palabraClave || null,
            palabrasSecundarias: [...new Set(datos.palabrasSecundarias.filter(Boolean))],
            socialTitulo: datos.socialTitulo || null,
            socialDescripcion: datos.socialDescripcion || null,
            version: { increment: 1 },
            editorId: actor.id !== actual.autorId ? actor.id : actual.editorId,
            ...(publicada ? { actualizadaEn: ahora() } : {}),
          },
          include: INCLUIR,
        });
        if (datos.fuentes) await guardarFuentes(tx, id, datos.fuentes, actor);
        if (datos.pregunta !== undefined) await guardarPregunta(tx, id, datos.pregunta);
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
      if (publicada) {
        // La casilla "Incluir en historias" o el titular corto pudieron cambiar (10.2).
        await sincronizarHistoria(db, id, ahora());
        await revalidar([resultado.antes, resultado.despues]);
      }
      return { version: resultado.n.version, slug: resultado.n.slug, publica: publicada };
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
      if (!n.publicadaEn) await revisarTopeBreves(n);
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
      await sincronizarHistoria(db, id, ahora());
      // Una Breve nueva no se avisa como nota nueva (10.5); si se vuelve a publicar tras un retiro, sí.
      await revalidar([rutaPublica(pub)], { avisar: !(pub.esBreve && !n.publicadaEn) });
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
      if (!n.publicadaEn) await revisarTopeBreves(n);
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
          await sincronizarHistoria(db, n.id, t);
          await revalidar([rutaPublica(n)], { avisar: !(n.esBreve && !n.publicadaEn) });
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
      await sincronizarHistoria(db, id, ahora());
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
            // Las revisiones de la Fase 1 no traen estos campos: se conservan los actuales.
            ...(s.bloques !== undefined
              ? {
                  impactoTabasco: s.impactoTabasco,
                  impactoNacional: s.impactoNacional,
                  gruposAfectados: s.gruposAfectados,
                  queFaltaSaber: s.queFaltaSaber,
                  bloques: s.bloques as Prisma.InputJsonValue,
                  esBreve: s.esBreve,
                  metodo: s.metodo,
                }
              : {}),
            // Las revisiones anteriores a la Fase 3 no traen el SEO: se conserva el actual.
            ...(s.palabrasSecundarias !== undefined
              ? {
                  seoTitulo: s.seoTitulo,
                  seoDescripcion: s.seoDescripcion,
                  palabraClave: s.palabraClave,
                  palabrasSecundarias: s.palabrasSecundarias,
                  socialTitulo: s.socialTitulo,
                  socialDescripcion: s.socialDescripcion,
                }
              : {}),
            palabrasPropias: palabrasPropias(s.cuerpo as unknown as NodoTipTap),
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
    ["impactoTabasco", "Impacto en Tabasco"],
    ["impactoNacional", "Impacto nacional"],
    ["gruposAfectados", "A quién afecta"],
    ["queFaltaSaber", "Qué falta saber"],
    ["esBreve", "Breve"],
    ["metodo", "Cómo hicimos esta nota"],
    ["seoTitulo", "Título SEO"],
    ["seoDescripcion", "Meta descripción"],
    ["palabraClave", "Palabra clave"],
    ["palabrasSecundarias", "Palabras secundarias"],
    ["socialTitulo", "Título para redes"],
    ["socialDescripcion", "Descripción para redes"],
  ];
  const cambios: Array<{ campo: string; antes: string; despues: string }> = [];
  const texto = (v: unknown) => (Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v));
  for (const [k, nombre] of campos) {
    if (texto(a[k]) !== texto(b[k])) cambios.push({ campo: nombre, antes: texto(a[k]), despues: texto(b[k]) });
  }
  const ca = textoPlano(a.cuerpo as unknown as NodoTipTap);
  const cb = textoPlano(b.cuerpo as unknown as NodoTipTap);
  if (ca !== cb) cambios.push({ campo: "Cuerpo", antes: ca, despues: cb });
  const bloquesDe = (x: Instantanea) => (Array.isArray(x.bloques) ? x.bloques : []);
  if (JSON.stringify(bloquesDe(a)) !== JSON.stringify(bloquesDe(b))) {
    cambios.push({
      campo: "Bloques infográficos",
      antes: `${bloquesDe(a).length} bloque(s)`,
      despues: `${bloquesDe(b).length} bloque(s)`,
    });
  }
  return cambios;
}
