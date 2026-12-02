/**
 * /.well-known/security.txt (RFC 9116; SPEC 13.1): a quién reportar una vulnerabilidad.
 * La fecha de caducidad se renueva sola: siempre 180 días después de hoy (el RFC pide menos de un año).
 */
export function textoSecurityTxt(opciones: { sitio: string; correo: string | null; ahora?: Date }): string {
  const sitio = opciones.sitio.replace(/\/$/, "");
  const vence = new Date((opciones.ahora ?? new Date()).getTime() + 180 * 86_400_000);
  vence.setUTCHours(0, 0, 0, 0);
  const contacto = opciones.correo ? `mailto:${opciones.correo}` : `${sitio}/contacto`;
  return [
    `Contact: ${contacto}`,
    `Expires: ${vence.toISOString()}`,
    "Preferred-Languages: es, en",
    `Canonical: ${sitio}/.well-known/security.txt`,
    "",
    "# Reporta vulnerabilidades en privado a este contacto. No publiques el detalle hasta que lo corrijamos.",
    "# Respondemos en un máximo de 5 días hábiles.",
    "",
  ].join("\n");
}
