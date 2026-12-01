import { describe, expect, it } from "vitest";
import { parseEnv } from "@/server/env";

const base = {
  TZ: "America/Mexico_City",
  APP_TIMEZONE: "America/Mexico_City",
  SITE_URL: "http://localhost:3000",
  DATABASE_URL: "postgresql://app:x@localhost:5432/vertex",
  REDIS_URL: "redis://localhost:6379",
  SESSION_SECRET: "a".repeat(64),
  ENCRYPTION_KEY: "b".repeat(64),
  STORAGE_PATH: "./storage",
  SMTP_HOST: "localhost",
  SMTP_PORT: "1025",
  SMTP_FROM: "Vertex <no-responder@boletin.vertexapp.org>",
};

describe("variables de entorno", () => {
  it("acepta una configuración completa sin IA", () => {
    const env = parseEnv({ ...base, ANTHROPIC_API_KEY: "" });
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.SMTP_PORT).toBe(1025);
    expect(env.AI_MODEL_WRITER).toBe("claude-sonnet-5-5");
  });

  it("rechaza una clave de cifrado corta y dice cuál falla", () => {
    expect(() => parseEnv({ ...base, ENCRYPTION_KEY: "corta" })).toThrow(/ENCRYPTION_KEY/);
  });

  it("exige la zona horaria de Ciudad de México", () => {
    expect(() => parseEnv({ ...base, TZ: "UTC" })).toThrow(/TZ/);
  });

  it("no incluye valores secretos en el mensaje de error", () => {
    try {
      parseEnv({ ...base, SESSION_SECRET: "secreto-filtrado" });
    } catch (e) {
      expect(String(e)).not.toContain("secreto-filtrado");
    }
  });
});
