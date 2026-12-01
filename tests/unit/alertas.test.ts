import { describe, expect, it } from "vitest";
import { alertar, resolver, type CanalesAlerta } from "@/server/alertas";
import { KvMemoria } from "@/server/kv";

describe("alertas", () => {
  function canales(t: { v: number }) {
    const enviados: string[] = [];
    const telegram: string[] = [];
    const c: CanalesAlerta = {
      kv: new KvMemoria(() => t.v),
      correosAdmin: async () => ["admin@x.test"],
      enviarCorreo: async (m) => {
        enviados.push(m.asunto);
        return true;
      },
      telegram: { token: "t", chatId: "1" },
      fetch: (async (_u: unknown, init?: RequestInit) => {
        telegram.push(String(init?.body));
        return new Response("{}");
      }) as typeof fetch,
    };
    return { c, enviados, telegram };
  }

  it("no repite la misma alerta antes de 30 minutos y avisa al resolverse", async () => {
    const t = { v: 0 };
    const { c, enviados, telegram } = canales(t);
    expect(await alertar(c, "db", "La base de datos no responde", "x")).toBe(true);
    t.v = 10 * 60_000;
    expect(await alertar(c, "db", "La base de datos no responde", "x")).toBe(false);
    t.v = 31 * 60_000;
    expect(await alertar(c, "db", "La base de datos no responde", "x")).toBe(true);
    expect(await resolver(c, "db")).toBe(true);
    expect(await resolver(c, "db")).toBe(false);
    expect(enviados).toEqual([
      "[Vertex] La base de datos no responde",
      "[Vertex] La base de datos no responde",
      "[Vertex] Resuelto: La base de datos no responde",
    ]);
    expect(telegram).toHaveLength(3);
  });
});
