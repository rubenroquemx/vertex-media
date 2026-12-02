/**
 * Límites de solicitudes (13.1) con ventana fija en Redis. El almacén es una interfaz para poder
 * probarlo sin Redis.
 */

export interface AlmacenContadores {
  /** Incrementa la llave y, si es nueva, le pone caducidad. Regresa el valor y los segundos restantes. */
  incrementar(llave: string, ventanaSeg: number): Promise<{ valor: number; restanteSeg: number }>;
  borrar(llave: string): Promise<void>;
}

export interface ReglaLimite {
  nombre: string;
  maximo: number;
  ventanaSeg: number;
}

export const LIMITES = {
  login: { nombre: "login", maximo: 10, ventanaSeg: 15 * 60 },
  recuperar: { nombre: "recuperar", maximo: 5, ventanaSeg: 60 * 60 },
  segundoFactor: { nombre: "2fa", maximo: 10, ventanaSeg: 15 * 60 },
  invitacion: { nombre: "invitacion", maximo: 10, ventanaSeg: 60 * 60 },
  subida: { nombre: "subida", maximo: 60, ventanaSeg: 60 * 60 },
  // Portal público (13.1: boletín, votos, búsqueda, "¿Te fue útil?" y eventos de lectura)
  evento: { nombre: "evento", maximo: 200, ventanaSeg: 10 * 60 },
  util: { nombre: "util", maximo: 20, ventanaSeg: 60 * 60 },
  voto: { nombre: "voto", maximo: 30, ventanaSeg: 60 * 60 },
  busqueda: { nombre: "busqueda", maximo: 60, ventanaSeg: 60 },
  boletin: { nombre: "boletin", maximo: 5, ventanaSeg: 60 * 60 },
  contacto: { nombre: "contacto", maximo: 5, ventanaSeg: 60 * 60 },
} satisfies Record<string, ReglaLimite>;

export interface ResultadoLimite {
  permitido: boolean;
  restantes: number;
  reintentarEnSeg: number;
}

export async function revisarLimite(
  almacen: AlmacenContadores,
  regla: ReglaLimite,
  clave: string,
): Promise<ResultadoLimite> {
  const { valor, restanteSeg } = await almacen.incrementar(`limite:${regla.nombre}:${clave}`, regla.ventanaSeg);
  const permitido = valor <= regla.maximo;
  return {
    permitido,
    restantes: Math.max(0, regla.maximo - valor),
    reintentarEnSeg: permitido ? 0 : restanteSeg,
  };
}

/** Almacén en memoria (pruebas y respaldo si Redis no responde en desarrollo). */
export class AlmacenMemoria implements AlmacenContadores {
  private datos = new Map<string, { valor: number; expira: number }>();
  constructor(private ahora: () => number = Date.now) {}

  async incrementar(llave: string, ventanaSeg: number) {
    const t = this.ahora();
    const actual = this.datos.get(llave);
    if (!actual || actual.expira <= t) {
      this.datos.set(llave, { valor: 1, expira: t + ventanaSeg * 1000 });
      return { valor: 1, restanteSeg: ventanaSeg };
    }
    actual.valor += 1;
    return { valor: actual.valor, restanteSeg: Math.ceil((actual.expira - t) / 1000) };
  }

  async borrar(llave: string) {
    this.datos.delete(llave);
  }
}
