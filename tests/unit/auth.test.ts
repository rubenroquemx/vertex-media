import { describe, expect, it } from "vitest";
import {
  hashContrasena,
  revisarContrasena,
  verificarContrasena,
  verificarContraHashFalso,
} from "@/server/auth/password";
import {
  codigoTotpActual,
  generarCodigosRecuperacion,
  generarSecretoTotp,
  hashCodigoRecuperacion,
  verificarTotp,
} from "@/server/auth/totp";
import { estadoSesion, requiereSegundoFactor, SESION } from "@/server/auth/politica";

describe("contraseñas", () => {
  it("usa Argon2id y verifica", async () => {
    const h = await hashContrasena("una frase larga y rara 42");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verificarContrasena(h, "una frase larga y rara 42")).toBe(true);
    expect(await verificarContrasena(h, "otra cosa distinta")).toBe(false);
  });

  it("un hash dañado no truena, solo no coincide", async () => {
    expect(await verificarContrasena("no-es-un-hash", "x")).toBe(false);
    expect(await verificarContraHashFalso("x")).toBe(false);
  });

  it.each([
    ["corta1", "corta"],
    ["password1234", "comun"],
    ["Contraseña2026", "comun"],
    ["Tabasco2027!!", "comun"],
    ["aaaaaaaaaaaaaaa", "repetida"],
    ["abcabcabcabcabc", "repetida"],
    ["rubenroque-portal-1", "contiene_correo"],
  ])("rechaza %s (%s)", (pw, motivo) => {
    expect(revisarContrasena(pw, "rubenroque@ejemplo.mx")).toBe(motivo);
  });

  it("acepta una frase larga", () => {
    expect(revisarContrasena("cocodrilo azul bebe pozol", "rubenroque@ejemplo.mx")).toBeNull();
  });
});

describe("doble factor TOTP", () => {
  it("acepta el código actual y el del periodo anterior, no otros", () => {
    const secreto = generarSecretoTotp();
    const ahora = Date.UTC(2026, 10, 30, 18, 0, 0);
    const codigo = codigoTotpActual(secreto, ahora);
    expect(verificarTotp(secreto, codigo, ahora)).toBe(Math.floor(ahora / 30_000));
    expect(verificarTotp(secreto, codigo, ahora + 30_000)).not.toBeNull();
    expect(verificarTotp(secreto, codigo, ahora + 120_000)).toBeNull();
    expect(verificarTotp(secreto, "12345", ahora)).toBeNull();
    expect(verificarTotp(secreto, "abcdef", ahora)).toBeNull();
  });

  it("genera 10 códigos de recuperación distintos y su hash ignora guiones y mayúsculas", () => {
    const codigos = generarCodigosRecuperacion();
    expect(codigos).toHaveLength(10);
    expect(new Set(codigos).size).toBe(10);
    const c = codigos[0]!;
    expect(c).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/);
    expect(hashCodigoRecuperacion(c.toUpperCase().replace("-", " "))).toBe(hashCodigoRecuperacion(c));
  });
});

describe("política de sesión", () => {
  const inicio = new Date("2026-11-30T12:00:00Z");
  const sesion = {
    createdAt: inicio,
    ultimaVez: inicio,
    expiraEn: new Date(inicio.getTime() + SESION.duracionMaximaMs),
    revocadaEn: null,
  };

  it("cierra por inactividad a las 8 h", () => {
    expect(estadoSesion(sesion, new Date(inicio.getTime() + 7.9 * 3600_000))).toBe("valida");
    expect(estadoSesion(sesion, new Date(inicio.getTime() + 8 * 3600_000))).toBe("inactiva");
  });

  it("caduca a los 7 días aunque haya actividad", () => {
    const activa = { ...sesion, ultimaVez: new Date(inicio.getTime() + 7 * 86400_000 - 1000) };
    expect(estadoSesion(activa, new Date(inicio.getTime() + 7 * 86400_000))).toBe("caducada");
  });

  it("una sesión revocada no vale", () => {
    expect(estadoSesion({ ...sesion, revocadaEn: inicio }, inicio)).toBe("revocada");
  });

  it("el doble factor es obligatorio para EDITOR y ADMIN", () => {
    expect(requiereSegundoFactor("ADMIN")).toBe(true);
    expect(requiereSegundoFactor("EDITOR")).toBe(true);
    expect(requiereSegundoFactor("REDACTOR")).toBe(false);
  });
});
