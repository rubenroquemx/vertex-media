/**
 * Fechas en la hora de Ciudad de México (SPEC sección 2).
 * La base de datos guarda en UTC; aquí se convierte solo para mostrar o calcular "el día".
 */

export const APP_TIMEZONE = "America/Mexico_City";

const formatoLargo = new Intl.DateTimeFormat("es-MX", {
  timeZone: APP_TIMEZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "30 de noviembre de 2026, 12:38" */
export function formatearFechaHora(fecha: Date): string {
  const partes = Object.fromEntries(
    formatoLargo.formatToParts(fecha).map((p) => [p.type, p.value]),
  );
  return `${partes.day} de ${partes.month} de ${partes.year}, ${partes.hour}:${partes.minute}`;
}

/** Desfase de CDMX respecto a UTC en minutos para esa fecha (hoy, −360). */
export function desfaseMinutos(fecha: Date): number {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIMEZONE,
    timeZoneName: "longOffset",
  })
    .formatToParts(fecha)
    .find((p) => p.type === "timeZoneName")?.value;
  // "GMT-06:00" o "GMT" (cero)
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(partes ?? "");
  if (!m) return 0;
  const signo = m[1] === "-" ? -1 : 1;
  return signo * (Number(m[2]) * 60 + Number(m[3]));
}

/** ISO 8601 con el desfase de CDMX: "2026-11-30T12:38:00-06:00" (sitemaps y JSON-LD). */
export function isoConDesfase(fecha: Date): string {
  const off = desfaseMinutos(fecha);
  const local = new Date(fecha.getTime() + off * 60_000);
  const base = local.toISOString().slice(0, 19);
  const signo = off < 0 ? "-" : "+";
  const abs = Math.abs(off);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${base}${signo}${hh}:${mm}`;
}

/** Inicio del día (00:00 de CDMX) que contiene esa fecha, como instante UTC. Sirve para los topes diarios. */
export function inicioDelDia(fecha: Date): Date {
  const off = desfaseMinutos(fecha);
  const local = new Date(fecha.getTime() + off * 60_000);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - off * 60_000);
}

/** "2026-11-30T14:00" escrito en hora de CDMX (campo datetime-local) → instante UTC. */
export function desdeLocalCdmx(valor: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(valor);
  if (!m) return null;
  const comoUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  // Primero con el desfase aproximado y luego con el de ese instante (por si cambia el horario).
  const aprox = new Date(comoUtc - desfaseMinutos(new Date(comoUtc)) * 60_000);
  return new Date(comoUtc - desfaseMinutos(aprox) * 60_000);
}

/** Instante UTC → "2026-11-30T14:00" en hora de CDMX (para el campo datetime-local). */
export function aLocalCdmx(fecha: Date): string {
  return isoConDesfase(fecha).slice(0, 16);
}

const formatoDia = new Intl.DateTimeFormat("es-MX", {
  timeZone: APP_TIMEZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "martes, 1 de diciembre de 2026" (cabecera del portal) */
export function formatearDia(fecha: Date): string {
  return formatoDia.format(fecha);
}

const formatoHora = new Intl.DateTimeFormat("es-MX", {
  timeZone: APP_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "09:40" (listas de Lo último) */
export function formatearHora(fecha: Date): string {
  return formatoHora.format(fecha);
}

/** Días completos que faltan para una fecha (en CDMX); 0 si ya pasó. */
export function diasHasta(destino: Date, desde = new Date()): number {
  const ms = inicioDelDia(destino).getTime() - inicioDelDia(desde).getTime();
  return Math.max(0, Math.round(ms / 86_400_000));
}
