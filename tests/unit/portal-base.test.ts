import { describe, expect, it } from "vitest";
import { avisoValido, firmaAviso } from "@/server/portal/aviso-interno";
import { diasHasta, formatearDia, formatearHora } from "@/lib/fechas";

const SECRETO = "a".repeat(64);

describe("aviso del worker para renovar el caché del portal (D40)", () => {
  it("acepta la firma del mismo minuto y hasta 2 minutos de diferencia", () => {
    const ahora = Date.UTC(2026, 11, 1, 18, 0, 30);
    const minuto = Math.floor(ahora / 60_000);
    expect(avisoValido(firmaAviso(SECRETO, minuto), SECRETO, ahora)).toBe(true);
    expect(avisoValido(firmaAviso(SECRETO, minuto - 2), SECRETO, ahora)).toBe(true);
    expect(avisoValido(firmaAviso(SECRETO, minuto - 3), SECRETO, ahora)).toBe(false);
  });

  it("rechaza otra clave, firmas vacías o mal formadas", () => {
    expect(avisoValido(firmaAviso("b".repeat(64)), SECRETO)).toBe(false);
    expect(avisoValido(null, SECRETO)).toBe(false);
    expect(avisoValido("123.zz", SECRETO)).toBe(false);
    expect(avisoValido(`${Math.floor(Date.now() / 60_000)}.${"0".repeat(64)}`, SECRETO)).toBe(false);
  });
});

describe("fechas del portal en hora de CDMX", () => {
  it("día largo y hora", () => {
    // 1 de diciembre de 2026, 00:30 UTC = 30 de noviembre, 18:30 en CDMX
    const f = new Date(Date.UTC(2026, 11, 1, 0, 30));
    expect(formatearDia(f)).toBe("lunes, 30 de noviembre de 2026");
    expect(formatearHora(f)).toBe("18:30");
  });

  it("días que faltan para la jornada electoral de 2027", () => {
    const jornada = new Date("2027-06-06T12:00:00-06:00");
    expect(diasHasta(jornada, new Date("2027-06-05T23:00:00-06:00"))).toBe(1);
    expect(diasHasta(jornada, new Date("2027-06-06T08:00:00-06:00"))).toBe(0);
    expect(diasHasta(jornada, new Date("2027-07-01T08:00:00-06:00"))).toBe(0);
    expect(diasHasta(jornada, new Date("2026-12-01T10:00:00-06:00"))).toBe(187);
  });
});
