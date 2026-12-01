import { describe, expect, it } from "vitest";
import { desfaseMinutos, formatearFechaHora, inicioDelDia, isoConDesfase } from "@/lib/fechas";

describe("fechas en hora de Ciudad de México", () => {
  const instante = new Date("2026-11-30T18:38:00Z"); // 12:38 en CDMX

  it("formatea en español con la hora local", () => {
    expect(formatearFechaHora(instante)).toBe("30 de noviembre de 2026, 12:38");
  });

  it("usa el desfase de −06:00", () => {
    expect(desfaseMinutos(instante)).toBe(-360);
    expect(isoConDesfase(instante)).toBe("2026-11-30T12:38:00-06:00");
  });

  it("el día empieza a las 00:00 de CDMX", () => {
    // 01:00 UTC del 1 de diciembre aún es 30 de noviembre en CDMX
    const noche = new Date("2026-12-01T01:00:00Z");
    expect(inicioDelDia(noche).toISOString()).toBe("2026-11-30T06:00:00.000Z");
  });
});

describe("campo de fecha y hora del panel", () => {
  it("interpreta la hora escrita como hora de CDMX", async () => {
    const { desdeLocalCdmx, aLocalCdmx } = await import("@/lib/fechas");
    const d = desdeLocalCdmx("2026-11-30T14:00");
    expect(d?.toISOString()).toBe("2026-11-30T20:00:00.000Z");
    expect(aLocalCdmx(d!)).toBe("2026-11-30T14:00");
    expect(desdeLocalCdmx("mañana")).toBeNull();
  });
});
