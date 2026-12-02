/** Envía un evento de lectura sin esperar respuesta (sin cookies ni datos personales; 10.1 y 12.5). */
export type PuntoInteraccion =
  | "escuchar"
  | "guardar"
  | "compartir"
  | "glosario"
  | "ficha"
  | "contexto"
  | "util"
  | "pregunta"
  | "seguir"
  | "siguiente"
  | "sigue_leyendo"
  | "medios"
  | "boletin"
  | "historia"
  | "historia_tarjeta"
  | "historia_final"
  | "historia_nota"
  | "vertex";

function enviar(datos: object) {
  try {
    const cuerpo = new Blob([JSON.stringify(datos)], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/evento", cuerpo)) {
      void fetch("/api/evento", { method: "POST", body: cuerpo, keepalive: true }).catch(() => {});
    }
  } catch {
    // La medición nunca rompe la lectura.
  }
}

export function eventoVista(nota: string) {
  enviar({ t: "vista", nota });
}

export function eventoClic(punto: PuntoInteraccion, nota?: string | null) {
  enviar({ t: "clic", punto, nota: nota ?? null });
}

export function eventoAnuncio(id: string, accion: "ver" | "clic") {
  enviar({ t: "anuncio", id, accion });
}
