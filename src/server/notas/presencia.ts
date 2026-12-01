import type { Kv } from "@/server/kv";

/**
 * Aviso de edición simultánea (SPEC 9): cada editor abierto manda un latido cada 10 s; si otra
 * persona latió en los últimos 30 s, se avisa.
 */

const VIGENCIA_SEG = 30;

type Registro = Record<string, { nombre: string; hasta: number }>;

export async function latido(
  kv: Kv,
  notaId: string,
  usuario: { id: string; nombre: string },
  ahora = Date.now(),
): Promise<string[]> {
  const llave = `editando:${notaId}`;
  const crudo = await kv.get(llave);
  const registro: Registro = crudo ? (JSON.parse(crudo) as Registro) : {};
  for (const [id, r] of Object.entries(registro)) if (r.hasta <= ahora) delete registro[id];
  registro[usuario.id] = { nombre: usuario.nombre, hasta: ahora + VIGENCIA_SEG * 1000 };
  await kv.set(llave, JSON.stringify(registro), VIGENCIA_SEG * 2);
  return Object.entries(registro)
    .filter(([id]) => id !== usuario.id)
    .map(([, r]) => r.nombre);
}
