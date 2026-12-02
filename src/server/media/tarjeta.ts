import sharp from "sharp";

/**
 * Tarjeta tipográfica (SPEC 12.6, último recurso; 14.3, imagen social de respaldo): fondo de la paleta,
 * titular corto, etiqueta de cobertura y el nombre del medio. 1600×900, como una foto más.
 * Las fuentes vienen del sistema (DejaVu en el contenedor; Georgia en Windows).
 */

const ANCHO = 1600;
const ALTO = 900;

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Parte el titular en renglones de hasta `max` caracteres, sin cortar palabras. Función pura. */
export function renglones(texto: string, max: number, maxRenglones: number): string[] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  const r: string[] = [];
  let actual = "";
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (prueba.length > max && actual) {
      r.push(actual);
      actual = p;
    } else {
      actual = prueba;
    }
  }
  if (actual) r.push(actual);
  if (r.length > maxRenglones) {
    const cortados = r.slice(0, maxRenglones);
    cortados[maxRenglones - 1] = `${cortados[maxRenglones - 1]!.replace(/[.,;:]?$/, "")}…`;
    return cortados;
  }
  return r;
}

export function svgTarjeta(opciones: { titular: string; cobertura: "NACIONAL" | "TABASCO" | null; medio: string }): string {
  const tabasco = opciones.cobertura === "TABASCO";
  const fondo = tabasco ? "#1F5662" : "#1A1D21";
  const etiqueta = tabasco ? "◆ TABASCO" : opciones.cobertura === "NACIONAL" ? "● NACIONAL" : "";
  // Ancho útil 1408 px. Una letra serif en negritas mide ~0.58 em: 88 px → 24 caracteres; 70 px → 31.
  const grandes = renglones(opciones.titular, 24, 99);
  const lineas = grandes.length <= 4 ? grandes : renglones(opciones.titular, 31, 5);
  const tam = grandes.length <= 4 ? 88 : 70;
  const alturaLinea = Math.round(tam * 1.15);
  const inicio = ALTO / 2 - ((lineas.length - 1) * alturaLinea) / 2 + tam / 3;
  const serif = "'Source Serif 4','DejaVu Serif',Georgia,serif";
  const sans = "'Inter','DejaVu Sans',Arial,sans-serif";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}" viewBox="0 0 ${ANCHO} ${ALTO}">
  <rect width="${ANCHO}" height="${ALTO}" fill="${fondo}"/>
  <rect x="96" y="96" width="120" height="8" fill="#FAFAF7"/>
  ${etiqueta ? `<text x="96" y="170" fill="#FAFAF7" font-family="${sans}" font-size="34" font-weight="700" letter-spacing="4">${escapar(etiqueta)}</text>` : ""}
  ${lineas
    .map(
      (l, i) =>
        `<text x="96" y="${Math.round(inicio + i * alturaLinea)}" fill="#FAFAF7" font-family="${serif}" font-size="${tam}" font-weight="700">${escapar(l)}</text>`,
    )
    .join("\n  ")}
  <text x="96" y="${ALTO - 96}" fill="#FAFAF7" font-family="${serif}" font-size="48" font-weight="700">${escapar(opciones.medio)}</text>
</svg>`;
}

export async function generarTarjeta(opciones: { titular: string; cobertura: "NACIONAL" | "TABASCO" | null; medio: string }): Promise<Buffer> {
  return sharp(Buffer.from(svgTarjeta(opciones))).png().toBuffer();
}
