/** Número de página de un listado (?pagina=N): entero de 1 a 500; cualquier otra cosa es la página 1. */
export const PAGINA_MAX = 500;

export function paginaValida(valor: string | undefined): number {
  const n = Number(valor ?? 1);
  return Number.isInteger(n) && n >= 1 && n <= PAGINA_MAX ? n : 1;
}
