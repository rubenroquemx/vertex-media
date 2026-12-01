import type { NodoTipTap } from "@/lib/notas/documento";

export interface MediaInfo {
  id: string;
  alt: string;
  credito: string;
  origen: string;
  ancho: number;
  alto: number;
  url: string | null;
  pieDeFoto?: string | null;
}

export interface NotaEditor {
  id: string;
  version: number;
  estado: "BORRADOR" | "EN_REVISION" | "PROGRAMADA" | "PUBLICADA" | "RETIRADA";
  titular: string;
  bajada: string;
  quePaso: string;
  porQueImporta: string;
  queSigue: string;
  cuerpo: NodoTipTap;
  cobertura: "NACIONAL" | "TABASCO" | null;
  tipo: "INFORMACION" | "ANALISIS" | "OPINION" | "VERIFICACION" | null;
  seccionId: string | null;
  municipioId: string | null;
  tagIds: string[];
  imagen: MediaInfo | null;
  autorNombre: string;
  rutaPublica: string | null;
  programadaPara: string | null;
  publicadaEnTexto: string | null;
  motivoRetiro: string | null;
}

export interface OpcionesEditor {
  secciones: Array<{ id: string; nombre: string }>;
  municipios: Array<{ id: string; nombre: string }>;
  etiquetas: Array<{ id: string; nombre: string; tipo: string }>;
  imagenes: MediaInfo[];
}

export interface PermisosEditor {
  editar: boolean;
  publicar: boolean;
  corregir: boolean;
  /** Crear etiquetas nuevas desde el editor (EDITOR y ADMIN). */
  crearEtiquetas: boolean;
}
