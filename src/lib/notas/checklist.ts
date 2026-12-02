import { marcasPendientes } from "./documento";
import { erroresBloques, textoBloques } from "./bloques";
import { PISO_PALABRAS, POR_QUE_TE_IMPORTA_MAX } from "./lectura";
import type { ReglaSeo } from "./seo";

/**
 * Checklist que bloquea Publicar (SPEC 9; DECISIONES D8). Función pura: la usan el editor (en vivo)
 * y el servidor (al publicar o programar).
 */

export const TITULAR_MAX = 110;
export const IMAGEN_ANCHO_MIN = 1200;

export interface DatosChecklist {
  titular: string;
  bajada: string | null;
  quePaso: string | null;
  porQueImporta: string | null;
  queSigue: string | null;
  cuerpoTexto: string;
  cobertura: string | null;
  tipo: string | null;
  seccionId: string | null;
  numEtiquetas: number;
  imagen: { alt: string; credito: string; origen: string | null; ancho: number } | null;
  /** Bloques infográficos (10.5), sin validar. */
  bloques: unknown[];
  palabrasPropias: number;
  esBreve: boolean;
  queFaltaSaber: string | null;
  /** Semáforo SEO (12.2): las reglas en rojo bloquean. */
  seo: ReglaSeo[];
}

export interface PuntoChecklist {
  clave: string;
  texto: string;
  ok: boolean;
  /** false = solo informa (no bloquea). */
  bloquea: boolean;
  detalle?: string;
}

const lleno = (v: string | null | undefined) => Boolean(v?.trim());

export function revisarChecklist(n: DatosChecklist): PuntoChecklist[] {
  const marcas = marcasPendientes(
    n.titular,
    n.bajada,
    n.quePaso,
    n.porQueImporta,
    n.queSigue,
    n.queFaltaSaber,
    n.cuerpoTexto,
    textoBloques(n.bloques),
  );
  const errores = erroresBloques(n.bloques);
  const primerError = errores.findIndex(Boolean);
  const porQue = n.porQueImporta?.trim() ?? "";
  const titular = n.titular.trim();
  const img = n.imagen;
  const rojos = n.seo.filter((r) => r.nivel === "rojo");
  return [
    {
      clave: "titular",
      texto: `Titular de máximo ${TITULAR_MAX} caracteres`,
      ok: titular.length > 0 && titular !== "Sin título" && titular.length <= TITULAR_MAX,
      bloquea: true,
      detalle: `${titular.length} de ${TITULAR_MAX}`,
    },
    { clave: "bajada", texto: "Bajada", ok: lleno(n.bajada), bloquea: true },
    {
      clave: "campos_fijos",
      texto: "Qué pasó, Por qué importa y Qué sigue",
      ok: lleno(n.quePaso) && lleno(n.porQueImporta) && lleno(n.queSigue),
      bloquea: true,
    },
    {
      clave: "por_que",
      texto: `"Por qué te importa" de máximo ${POR_QUE_TE_IMPORTA_MAX} caracteres`,
      ok: porQue.length > 0 && porQue.length <= POR_QUE_TE_IMPORTA_MAX,
      bloquea: true,
      detalle: `${porQue.length} de ${POR_QUE_TE_IMPORTA_MAX}`,
    },
    { clave: "cuerpo", texto: "Cuerpo de la nota", ok: lleno(n.cuerpoTexto), bloquea: true },
    {
      clave: "palabras",
      texto: `${PISO_PALABRAS} palabras propias o marcarla como Breve`,
      ok: n.palabrasPropias >= PISO_PALABRAS || n.esBreve,
      bloquea: true,
      detalle: `${n.palabrasPropias} palabras propias${n.esBreve ? " · Breve" : ""}`,
    },
    {
      clave: "bloques",
      texto: "Al menos un bloque infográfico (notas de Información)",
      ok: n.tipo !== "INFORMACION" || errores.some((e) => e === null),
      bloquea: true,
    },
    {
      clave: "bloques_validos",
      texto: "Bloques infográficos completos",
      ok: primerError === -1,
      bloquea: true,
      detalle: primerError === -1 ? undefined : `Bloque ${primerError + 1}: ${errores[primerError]}`,
    },
    {
      clave: "imagen",
      texto: `Imagen principal de al menos ${IMAGEN_ANCHO_MIN} px con texto alternativo, crédito y origen`,
      ok: Boolean(img && lleno(img.alt) && lleno(img.credito) && img.origen && img.ancho >= IMAGEN_ANCHO_MIN),
      bloquea: true,
      detalle: img ? `${img.ancho} px de ancho` : "Sin imagen",
    },
    { clave: "etiquetas", texto: "Al menos una etiqueta", ok: n.numEtiquetas > 0, bloquea: true },
    { clave: "cobertura_tipo", texto: "Cobertura y tipo de contenido", ok: Boolean(n.cobertura && n.tipo), bloquea: true },
    { clave: "seccion", texto: "Sección (define la dirección de la nota)", ok: Boolean(n.seccionId), bloquea: true },
    {
      clave: "marcas",
      texto: "Sin marcas [VERIFICAR] ni [FALTA]",
      ok: marcas.length === 0,
      bloquea: true,
      detalle: marcas.length ? marcas.join(", ") : undefined,
    },
    {
      clave: "seo",
      texto: "SEO sin reglas en rojo",
      ok: rojos.length === 0,
      bloquea: true,
      detalle: rojos.length ? rojos.map((r) => r.texto).join(" · ") : undefined,
    },
  ];
}

export function checklistAprobado(puntos: PuntoChecklist[]): boolean {
  return puntos.every((p) => p.ok || !p.bloquea);
}
