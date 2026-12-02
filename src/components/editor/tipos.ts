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
  /** Notas publicadas este mes con esta foto como principal (aviso desde 3, 12.6). */
  usosMes?: number;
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
  // La lectura de Vertex (10.4)
  impactoTabasco: number | null;
  impactoNacional: number | null;
  gruposAfectados: string[];
  queFaltaSaber: string;
  // Bloques infográficos (10.5), fuentes y método
  bloques: unknown[];
  esBreve: boolean;
  metodo: string;
  fuentes: FuenteEditor[];
  pregunta: { pregunta: string; opciones: string[] } | null;
  // Historias del día (10.2)
  incluirEnHistorias: boolean;
  tituloCorto: string;
  // SEO (12.2)
  seoTitulo: string;
  seoDescripcion: string;
  palabraClave: string;
  palabrasSecundarias: string[];
  socialTitulo: string;
  socialDescripcion: string;
}

export interface FuenteEditor {
  id?: string;
  url: string;
  medio: string;
  queDatoAporta: string;
  enfoque: "FAVORABLE" | "NEUTRAL" | "CRITICO" | null;
  justificacion: string;
}

export interface OpcionesEditor {
  secciones: Array<{ id: string; nombre: string }>;
  municipios: Array<{ id: string; nombre: string }>;
  etiquetas: Array<{ id: string; nombre: string; tipo: string }>;
  imagenes: MediaInfo[];
  /** Origen del portal (SITE_URL) y nombre del medio, para el semáforo y las vistas previas SEO. */
  sitio: string;
  nombreMedio: string;
}

export interface PermisosEditor {
  editar: boolean;
  publicar: boolean;
  corregir: boolean;
  /** Crear etiquetas nuevas desde el editor (EDITOR y ADMIN). */
  crearEtiquetas: boolean;
}
