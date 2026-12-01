/**
 * Almacén clave-valor con caducidad. En la app es Redis; en pruebas, memoria.
 * Lo usan el segundo factor pendiente, el bloqueo de cuentas y los avisos de edición simultánea.
 */
export interface Kv {
  get(llave: string): Promise<string | null>;
  set(llave: string, valor: string, ttlSeg: number): Promise<void>;
  /** Guarda solo si no existe. Regresa true si la guardó. */
  setSiNoExiste(llave: string, valor: string, ttlSeg: number): Promise<boolean>;
  del(llave: string): Promise<void>;
  /** Incrementa; si la llave es nueva le pone la caducidad. */
  incr(llave: string, ttlSeg: number): Promise<number>;
}

export class KvMemoria implements Kv {
  private datos = new Map<string, { valor: string; expira: number }>();
  constructor(private ahora: () => number = Date.now) {}

  private vivo(llave: string) {
    const d = this.datos.get(llave);
    if (d && d.expira <= this.ahora()) {
      this.datos.delete(llave);
      return undefined;
    }
    return d;
  }

  async get(llave: string) {
    return this.vivo(llave)?.valor ?? null;
  }
  async set(llave: string, valor: string, ttlSeg: number) {
    this.datos.set(llave, { valor, expira: this.ahora() + ttlSeg * 1000 });
  }
  async setSiNoExiste(llave: string, valor: string, ttlSeg: number) {
    if (this.vivo(llave)) return false;
    await this.set(llave, valor, ttlSeg);
    return true;
  }
  async del(llave: string) {
    this.datos.delete(llave);
  }
  async incr(llave: string, ttlSeg: number) {
    const d = this.vivo(llave);
    const valor = (d ? Number(d.valor) : 0) + 1;
    this.datos.set(llave, { valor: String(valor), expira: d?.expira ?? this.ahora() + ttlSeg * 1000 });
    return valor;
  }
}
