/**
 * Barras dibujadas con SVG y atributos (sin `style` en línea, que la CSP con nonce bloquea en producción, 13.1).
 * Las clases dan el color con los tokens de diseño.
 */

/** Barra horizontal de 0 a 100 (siempre desde cero). */
export function BarraSimple({ porcentaje, className, claseRelleno }: { porcentaje: number; className?: string; claseRelleno?: string }) {
  const p = Math.max(0, Math.min(100, porcentaje));
  return (
    <svg className={className} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <rect x="0" y="0" width={p} height="10" className={claseRelleno} />
    </svg>
  );
}

/** Barra apilada (votos, enfoques): cada parte ocupa su proporción, con una separación pequeña. */
export function BarraApilada({ partes, className }: { partes: Array<{ valor: number; clase?: string }>; className?: string }) {
  const visibles = partes.filter((p) => p.valor > 0);
  const total = visibles.reduce((a, p) => a + p.valor, 0);
  if (!total) return null;
  const sep = visibles.length > 1 ? 0.6 : 0;
  const ancho = 100 - sep * (visibles.length - 1);
  const anchos = visibles.map((p) => (p.valor / total) * ancho);
  const inicios = anchos.map((_, i) => anchos.slice(0, i).reduce((a, w) => a + w + sep, 0));
  return (
    <svg className={className} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {visibles.map((p, i) => (
        <rect key={i} x={inicios[i]} y="0" width={anchos[i]} height="10" className={p.clase} />
      ))}
    </svg>
  );
}

/** Cuadro de color (colores de partido, siempre junto al nombre). */
export function CuadroColor({ color, className }: { color: string; className?: string }) {
  return (
    <svg className={className} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <rect width="12" height="12" rx="2" fill={color} />
    </svg>
  );
}
