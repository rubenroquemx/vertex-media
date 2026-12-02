/**
 * Los 17 municipios de Tabasco en un mapa esquemático (una casilla por municipio, en su posición aproximada
 * de oeste a este y de la costa a la sierra). No es un mapa geográfico exacto: sirve para ubicar y como enlace.
 */
export const MAPA_MUNICIPIOS: Array<{ slug: string; nombre: string; col: number; fila: number }> = [
  { slug: "paraiso", nombre: "Paraíso", col: 1, fila: 0 },
  { slug: "centla", nombre: "Centla", col: 4, fila: 0 },
  { slug: "cardenas", nombre: "Cárdenas", col: 0, fila: 1 },
  { slug: "comalcalco", nombre: "Comalcalco", col: 1, fila: 1 },
  { slug: "jalpa-de-mendez", nombre: "Jalpa de Méndez", col: 2, fila: 1 },
  { slug: "nacajuca", nombre: "Nacajuca", col: 3, fila: 1 },
  { slug: "jonuta", nombre: "Jonuta", col: 5, fila: 1 },
  { slug: "huimanguillo", nombre: "Huimanguillo", col: 0, fila: 2 },
  { slug: "cunduacan", nombre: "Cunduacán", col: 1, fila: 2 },
  { slug: "centro", nombre: "Centro", col: 3, fila: 2 },
  { slug: "macuspana", nombre: "Macuspana", col: 4, fila: 2 },
  { slug: "emiliano-zapata", nombre: "Emiliano Zapata", col: 5, fila: 2 },
  { slug: "balancan", nombre: "Balancán", col: 6, fila: 2 },
  { slug: "teapa", nombre: "Teapa", col: 2, fila: 3 },
  { slug: "jalapa", nombre: "Jalapa", col: 3, fila: 3 },
  { slug: "tacotalpa", nombre: "Tacotalpa", col: 4, fila: 3 },
  { slug: "tenosique", nombre: "Tenosique", col: 6, fila: 3 },
];

export const NOMBRE_MUNICIPIO: Record<string, string> = Object.fromEntries(MAPA_MUNICIPIOS.map((m) => [m.slug, m.nombre]));
