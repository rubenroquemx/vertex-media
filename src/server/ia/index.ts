/**
 * Interfaz de IA (SPEC 7.3). En la Fase 1 solo existe el proveedor simulado: sin ANTHROPIC_API_KEY
 * el panel muestra "IA no configurada" y nada falla. El proveedor real (SDK de Anthropic, modelos
 * desde AI_MODEL_WRITER y AI_MODEL_LIGHT, registro en AiJob) llega en la Fase 5.
 */

export type NivelModelo = "redaccion" | "ligero";

export interface SolicitudIA {
  tarea: string;
  nivel: NivelModelo;
  sistema: string;
  /** Texto de terceros (fuentes): se entrega marcado como datos, nunca como instrucciones (13.1). */
  datos?: string;
  instruccion: string;
}

export interface RespuestaIA {
  configurada: boolean;
  texto: string;
  modelo: string;
  tokensEntrada: number;
  tokensSalida: number;
}

export interface ProveedorIA {
  readonly configurada: boolean;
  generar(s: SolicitudIA): Promise<RespuestaIA>;
}

export const MENSAJE_NO_CONFIGURADA = "IA no configurada";

/** Respuestas simuladas: sirven para desarrollar y para las pruebas, sin gastar ni usar la red. */
export class ProveedorSimulado implements ProveedorIA {
  readonly configurada = false;
  constructor(private respuestas: Record<string, string> = {}) {}

  async generar(s: SolicitudIA): Promise<RespuestaIA> {
    return {
      configurada: false,
      texto: this.respuestas[s.tarea] ?? MENSAJE_NO_CONFIGURADA,
      modelo: "simulado",
      tokensEntrada: 0,
      tokensSalida: 0,
    };
  }
}

export function crearProveedorIA(env: { ANTHROPIC_API_KEY?: string }): ProveedorIA {
  // Fase 1: aunque exista la clave, todavía no se llama a la API (la integración es de la Fase 5).
  void env;
  return new ProveedorSimulado();
}
