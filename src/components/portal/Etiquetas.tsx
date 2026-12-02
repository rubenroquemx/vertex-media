import s from "./portal.module.css";

/** Etiquetas de cobertura y tipo (lienzo v2, anotación 3): nunca solo color, siempre con forma ●/◆ y palabra. */

export type Cobertura = "NACIONAL" | "TABASCO";
export type TipoNota = "INFORMACION" | "ANALISIS" | "OPINION" | "VERIFICACION";

export const NOMBRE_TIPO: Record<TipoNota, string> = {
  INFORMACION: "Información",
  ANALISIS: "Análisis",
  OPINION: "Opinión",
  VERIFICACION: "Verificación",
};

export function EtiquetaCobertura({ cobertura, municipio }: { cobertura: Cobertura | null; municipio?: string | null }) {
  if (municipio) return <span className={`${s.etiqueta} ${s.etMunicipio}`}>◆ {municipio}</span>;
  if (cobertura === "TABASCO") return <span className={`${s.etiqueta} ${s.etTabasco}`}>◆ Tabasco</span>;
  if (cobertura === "NACIONAL") return <span className={`${s.etiqueta} ${s.etNacional}`}>● Nacional</span>;
  return null;
}

export function EtiquetaTipo({ tipo }: { tipo: TipoNota | null }) {
  if (!tipo) return null;
  return <span className={`${s.etiqueta} ${tipo === "OPINION" ? s.etOpinion : s.etTipo}`}>{NOMBRE_TIPO[tipo]}</span>;
}

export function EtiquetaBreve() {
  return <span className={`${s.etiqueta} ${s.etBreve}`}>Breve</span>;
}
