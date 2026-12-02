import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";

/**
 * Caché de los datos del portal (SPEC 12.4, DECISIONES D40).
 * Las páginas se siguen generando en cada visita (la CSP con nonce lo exige), pero las consultas a la base
 * se guardan en caché y se invalidan todas juntas al publicar, corregir o retirar. Cinco minutos de vida como
 * respaldo por si algún aviso no llega.
 *
 * Ojo: el caché guarda JSON. Las fechas salen como texto ISO, por eso los datos del portal usan `string`.
 */

export const ETIQUETA_PORTAL = "portal";

export function enCache<A extends unknown[], R>(fn: (...args: A) => Promise<R>, clave: string, segundos = 300) {
  return unstable_cache(fn, ["portal", clave], { tags: [ETIQUETA_PORTAL], revalidate: segundos });
}

/** Marca como vencidos todos los datos del portal; la siguiente visita lee de la base. */
export function invalidarPortal() {
  revalidateTag(ETIQUETA_PORTAL, { expire: 0 });
}
