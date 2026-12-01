/**
 * Crea el objeto la primera vez que se usa, no al importar el módulo. Así `next build` puede
 * analizar las páginas sin variables de entorno ni conexiones a la base de datos o Redis.
 */
export function perezoso<T extends object>(crear: () => T): T {
  let instancia: T | undefined;
  const obtener = () => (instancia ??= crear());
  return new Proxy({} as T, {
    get(_, prop) {
      const objetivo = obtener();
      const valor = Reflect.get(objetivo, prop, objetivo);
      return typeof valor === "function" ? valor.bind(objetivo) : valor;
    },
    has(_, prop) {
      return Reflect.has(obtener(), prop);
    },
  });
}
