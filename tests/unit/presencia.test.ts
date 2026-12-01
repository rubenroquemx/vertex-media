import { describe, expect, it } from "vitest";
import { KvMemoria } from "@/server/kv";
import { latido } from "@/server/notas/presencia";

describe("aviso de edición simultánea", () => {
  it("avisa si otra persona tiene la nota abierta y deja de avisar cuando se va", async () => {
    let t = 0;
    const kv = new KvMemoria(() => t);
    const ana = { id: "a", nombre: "Ana" };
    const beto = { id: "b", nombre: "Beto" };
    expect(await latido(kv, "n1", ana, t)).toEqual([]);
    expect(await latido(kv, "n1", beto, t)).toEqual(["Ana"]);
    t = 20_000;
    expect(await latido(kv, "n1", ana, t)).toEqual(["Beto"]);
    t = 55_000; // Beto dejó de latir hace 55 s
    expect(await latido(kv, "n1", ana, t)).toEqual([]);
    expect(await latido(kv, "otra", beto, t)).toEqual([]);
  });
});
