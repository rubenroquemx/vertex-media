import { z } from "zod";

/**
 * Bloques infográficos de la nota (SPEC 10.5). Biblioteca fija: solo estos tipos existen.
 * En la Fase 2 se llenan a mano en el editor; en la Fase 5 los propone la IA con el mismo esquema.
 * Funciones puras: las usan el editor (vista previa), el servidor (al guardar) y el portal (al dibujar).
 */

const texto = (max: number, min = 1) => z.string().trim().min(min, "Este campo es obligatorio.").max(max);
const textoOpcional = (max: number) => z.string().trim().max(max).optional().default("");
const fuente = texto(160).describe("De dónde sale el dato");
const numero = z.number().finite();
const fechaIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Usa una fecha válida.");
// Enlaces de la línea de tiempo: solo notas propias (rutas internas), nunca otros sitios.
const rutaInterna = z
  .string()
  .trim()
  .regex(/^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/, "Usa una dirección de este portal, como /congresos/nombre-de-la-nota.")
  .optional()
  .or(z.literal(""));
const colorPartido = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Usa un color como #8A1538.").optional().or(z.literal(""));

export const MAX_PALABRAS_CITA = 25;
const palabras = (t: string) => t.split(/\s+/).filter(Boolean).length;

const bCifras = z.object({
  tipo: z.literal("cifras"),
  titulo: textoOpcional(80),
  cifras: z
    .array(
      z.object({
        valor: numero,
        unidad: textoOpcional(20),
        descripcion: texto(140),
        comparacion: z.enum(["", "sube", "baja", "igual"]).default(""),
        textoComparacion: textoOpcional(80),
        fuente,
      }),
    )
    .min(2, "En cifras lleva de 2 a 4 números.")
    .max(4, "En cifras lleva de 2 a 4 números."),
});

const bComparativa = z
  .object({
    tipo: z.literal("comparativa"),
    titulo: texto(120),
    unidad: textoOpcional(20),
    // Si las barras son partes de un todo en porcentaje, deben sumar 100.
    partesDeUnTodo: z.boolean().default(false),
    barras: z
      .array(z.object({ etiqueta: texto(60), valor: numero.min(0, "Las barras empiezan en cero: no uses negativos.") }))
      .min(2, "La comparativa lleva de 2 a 6 barras.")
      .max(6, "La comparativa lleva de 2 a 6 barras."),
    fuente,
  })
  .superRefine((b, ctx) => {
    if (b.partesDeUnTodo && b.unidad.trim() === "%") {
      const suma = b.barras.reduce((a, x) => a + x.valor, 0);
      if (Math.abs(suma - 100) > 0.5) {
        ctx.addIssue({ code: "custom", message: `Los porcentajes suman ${suma}, no 100.`, path: ["barras"] });
      }
    }
  });

const bVotacion = z
  .object({
    tipo: z.literal("votacion"),
    titulo: texto(120),
    aFavor: z.number().int().min(0),
    enContra: z.number().int().min(0),
    abstenciones: z.number().int().min(0),
    ausentes: z.number().int().min(0).default(0),
    partidos: z
      .array(
        z.object({
          partido: texto(40),
          color: colorPartido,
          aFavor: z.number().int().min(0),
          enContra: z.number().int().min(0),
          abstenciones: z.number().int().min(0),
        }),
      )
      .max(12)
      .default([]),
    fuente,
  })
  .superRefine((v, ctx) => {
    if (v.aFavor + v.enContra + v.abstenciones === 0) {
      ctx.addIssue({ code: "custom", message: "La votación no tiene votos.", path: ["aFavor"] });
    }
    if (v.partidos.length) {
      const suma = (k: "aFavor" | "enContra" | "abstenciones") => v.partidos.reduce((a, p) => a + p[k], 0);
      for (const [k, nombre] of [
        ["aFavor", "a favor"],
        ["enContra", "en contra"],
        ["abstenciones", "abstenciones"],
      ] as const) {
        if (suma(k) !== v[k]) {
          ctx.addIssue({
            code: "custom",
            message: `El desglose por partido da ${suma(k)} ${nombre}, pero el total dice ${v[k]}.`,
            path: ["partidos"],
          });
        }
      }
    }
  });

const bLineaTiempo = z.object({
  tipo: z.literal("lineaTiempo"),
  titulo: textoOpcional(80),
  hitos: z
    .array(z.object({ fecha: fechaIso, texto: texto(140), enlace: rutaInterna }))
    .min(3, "La línea de tiempo lleva de 3 a 6 hitos.")
    .max(6, "La línea de tiempo lleva de 3 a 6 hitos."),
});

const bQuienDijo = z
  .object({
    tipo: z.literal("quienDijo"),
    titulo: textoOpcional(80),
    citas: z
      .array(
        z.object({
          texto: texto(220).refine((t) => palabras(t) <= MAX_PALABRAS_CITA, {
            message: `Cada cita lleva máximo ${MAX_PALABRAS_CITA} palabras.`,
          }),
          nombre: texto(80),
          cargo: texto(120),
          postura: z.enum(["a_favor", "en_contra", "otra"]).default("otra"),
          fuente,
        }),
      )
      .min(2, "Quién dijo qué lleva de 2 a 4 citas.")
      .max(4, "Quién dijo qué lleva de 2 a 4 citas."),
  })
  .superRefine((b, ctx) => {
    const posturas = new Set(b.citas.map((c) => c.postura));
    if ((posturas.has("a_favor") && !posturas.has("en_contra")) || (posturas.has("en_contra") && !posturas.has("a_favor"))) {
      ctx.addIssue({
        code: "custom",
        message: "Incluye al menos una postura de cada lado (a favor y en contra).",
        path: ["citas"],
      });
    }
  });

const bMapa = z.object({
  tipo: z.literal("mapa"),
  titulo: texto(120),
  municipios: z
    .array(z.object({ slug: z.string().regex(/^[a-z-]+$/), dato: textoOpcional(60) }))
    .min(1, "Elige al menos un municipio.")
    .max(17),
  fuente: textoOpcional(160),
});

const bAntesDespues = z.object({
  tipo: z.literal("antesDespues"),
  titulo: texto(120),
  filas: z
    .array(z.object({ concepto: texto(80), antes: texto(160), ahora: texto(160) }))
    .min(1, "Agrega al menos una fila.")
    .max(8),
  fuente: textoOpcional(160),
});

const bProceso = z
  .object({
    tipo: z.literal("proceso"),
    titulo: texto(120),
    etapas: z.array(texto(80)).min(2, "El proceso lleva de 2 a 8 etapas.").max(8, "El proceso lleva de 2 a 8 etapas."),
    actual: z.number().int().min(0),
  })
  .refine((p) => p.actual < p.etapas.length, { message: "Marca cuál es la etapa actual.", path: ["actual"] });

const bPuntosClave = z.object({
  tipo: z.literal("puntosClave"),
  titulo: textoOpcional(80),
  puntos: z.array(texto(160)).min(3, "Lleva de 3 a 5 puntos clave.").max(5, "Lleva de 3 a 5 puntos clave."),
});

export const esquemaBloque = z.discriminatedUnion("tipo", [
  bCifras,
  bComparativa,
  bVotacion,
  bLineaTiempo,
  bQuienDijo,
  bMapa,
  bAntesDespues,
  bProceso,
  bPuntosClave,
]);

export const TIPOS_BLOQUE = [
  "cifras",
  "comparativa",
  "votacion",
  "lineaTiempo",
  "quienDijo",
  "mapa",
  "antesDespues",
  "proceso",
  "puntosClave",
] as const;

export const MAX_BLOQUES = 4;
export const esquemaBloques = z.array(esquemaBloque).max(MAX_BLOQUES, `Una nota lleva máximo ${MAX_BLOQUES} bloques.`);

export type Bloque = z.infer<typeof esquemaBloque>;
export type BloqueEntrada = z.input<typeof esquemaBloque>;
export type TipoBloque = Bloque["tipo"];

export const NOMBRE_BLOQUE: Record<TipoBloque, string> = {
  cifras: "En cifras",
  comparativa: "Comparativa",
  votacion: "Votación",
  lineaTiempo: "Línea de tiempo",
  quienDijo: "Quién dijo qué",
  mapa: "Mapa de Tabasco",
  antesDespues: "Antes / después",
  proceso: "Proceso",
  puntosClave: "Puntos clave",
};

/** Bloque nuevo con lo mínimo para empezar a llenarlo en el editor. */
export function bloqueVacio(tipo: TipoBloque): BloqueEntrada {
  const cifra = { valor: 0, unidad: "", descripcion: "", comparacion: "" as const, textoComparacion: "", fuente: "" };
  switch (tipo) {
    case "cifras":
      return { tipo, titulo: "", cifras: [cifra, { ...cifra }] };
    case "comparativa":
      return { tipo, titulo: "", unidad: "", partesDeUnTodo: false, barras: [{ etiqueta: "", valor: 0 }, { etiqueta: "", valor: 0 }], fuente: "" };
    case "votacion":
      return { tipo, titulo: "", aFavor: 0, enContra: 0, abstenciones: 0, ausentes: 0, partidos: [], fuente: "" };
    case "lineaTiempo":
      return { tipo, titulo: "", hitos: [0, 1, 2].map(() => ({ fecha: "", texto: "", enlace: "" })) };
    case "quienDijo":
      return {
        tipo,
        titulo: "",
        citas: [0, 1].map(() => ({ texto: "", nombre: "", cargo: "", postura: "otra" as const, fuente: "" })),
      };
    case "mapa":
      return { tipo, titulo: "", municipios: [], fuente: "" };
    case "antesDespues":
      return { tipo, titulo: "", filas: [{ concepto: "", antes: "", ahora: "" }], fuente: "" };
    case "proceso":
      return { tipo, titulo: "", etapas: ["Iniciativa", "Comisión", "Pleno", "Publicación"], actual: 0 };
    case "puntosClave":
      return { tipo, titulo: "", puntos: ["", "", ""] };
  }
}

/** Revisa cada bloque y regresa el primer problema de cada uno (para el editor y el checklist). */
export function erroresBloques(bloques: unknown[]): Array<string | null> {
  return bloques.map((b) => {
    const r = esquemaBloque.safeParse(b);
    return r.success ? null : (r.error.issues[0]?.message ?? "Revisa los datos del bloque.");
  });
}

/** Bloques ya validados para dibujar; los que no pasan se omiten (nunca se publica un dato roto). */
export function bloquesValidos(valor: unknown): Bloque[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((b) => {
    const r = esquemaBloque.safeParse(b);
    return r.success ? [r.data] : [];
  });
}

/** Todo el texto de los bloques (para buscar marcas [VERIFICAR] y [FALTA]). */
export function textoBloques(bloques: unknown[]): string {
  const partes: string[] = [];
  const recorrer = (v: unknown) => {
    if (typeof v === "string") partes.push(v);
    else if (Array.isArray(v)) v.forEach(recorrer);
    else if (v && typeof v === "object") Object.values(v).forEach(recorrer);
  };
  recorrer(bloques);
  return partes.join("\n");
}

/** Escala de 0 a 100 para dibujar barras siempre desde cero (sin escalas engañosas). */
export function porcentajeDeBarra(valor: number, maximo: number): number {
  if (maximo <= 0 || valor <= 0) return 0;
  return Math.min(100, (valor / maximo) * 100);
}

const formatoNumero = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
export function formatearNumero(n: number): string {
  return formatoNumero.format(n);
}
