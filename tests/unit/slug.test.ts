import { describe, expect, it } from "vitest";
import { SLUGS_RESERVADOS, slugDisponible, slugNota, slugSimple } from "@/lib/slug";

describe("slugs", () => {
  it("quita acentos, palabras vacías y deja máximo 6 palabras", () => {
    expect(slugNota("El Congreso de Tabasco aprueba la reforma electoral para la elección de 2027")).toBe(
      "congreso-tabasco-aprueba-reforma-electoral-eleccion",
    );
  });

  it("maneja eñes y signos", () => {
    expect(slugNota("¿Qué pasó en Nacajuca? Año récord")).toBe("paso-nacajuca-ano-record");
  });

  it("nunca regresa vacío", () => {
    expect(slugNota("¡¿?!")).toBe("nota");
  });

  it("el slug simple conserva todas las palabras", () => {
    expect(slugSimple("Jalpa de Méndez")).toBe("jalpa-de-mendez");
  });

  it("agrega sufijo cuando el slug ya existe", async () => {
    const usados = new Set(["reforma", "reforma-2"]);
    expect(await slugDisponible("reforma", async (s) => usados.has(s))).toBe("reforma-3");
  });

  it("reserva las rutas fijas", () => {
    expect(SLUGS_RESERVADOS.has("nacional")).toBe(true);
    expect(SLUGS_RESERVADOS.has("congresos")).toBe(false);
  });
});
