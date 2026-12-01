import { describe, expect, it } from "vitest";
import { crearProveedorIA, MENSAJE_NO_CONFIGURADA, ProveedorSimulado } from "@/server/ia";

describe("IA en la fase 1", () => {
  it("sin clave responde 'IA no configurada' y no falla", async () => {
    const ia = crearProveedorIA({});
    expect(ia.configurada).toBe(false);
    const r = await ia.generar({ tarea: "titulares", nivel: "ligero", sistema: "x", instruccion: "y" });
    expect(r.texto).toBe(MENSAJE_NO_CONFIGURADA);
    expect(r.tokensEntrada + r.tokensSalida).toBe(0);
  });

  it("el simulado devuelve respuestas preparadas para las pruebas", async () => {
    const ia = new ProveedorSimulado({ titulares: '["Uno","Dos","Tres"]' });
    expect((await ia.generar({ tarea: "titulares", nivel: "ligero", sistema: "", instruccion: "" })).texto).toContain("Dos");
  });
});
