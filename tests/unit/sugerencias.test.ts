import { describe, expect, it } from "vitest";
import { normalizar, quisisteDecir, similitud, vocabularioDe } from "@/lib/sugerencias";
import { paginaValida as paginaValidaPura } from "@/lib/paginas";

describe("¿Quisiste decir…? (SPEC 10)", () => {
  const vocabulario = vocabularioDe([
    "El Congreso de Tabasco aprueba el presupuesto 2027",
    "Cabildo de Centro revisa tarifas de agua",
    "Elección judicial",
  ]);

  it("normaliza sin acentos ni signos", () => {
    expect(normalizar("¡Elección  Judicial!")).toBe("eleccion judicial");
  });

  it("la similitud de trigramas es 1 para palabras iguales y baja para distintas", () => {
    expect(similitud("congreso", "congreso")).toBe(1);
    expect(similitud("congreso", "tarifas")).toBeLessThan(0.1);
  });

  it("corrige palabras mal escritas con palabras del portal", () => {
    expect(quisisteDecir("presupueto", vocabulario)).toBe("presupuesto");
    expect(quisisteDecir("congeso tabsco", vocabulario)).toBe("congreso tabasco");
  });

  it("no propone nada si todo existe o no hay nada parecido", () => {
    expect(quisisteDecir("presupuesto", vocabulario)).toBeNull();
    expect(quisisteDecir("xilofono", vocabulario)).toBeNull();
  });

  it("la página de un listado siempre es un entero válido", () => {
    expect(paginaValidaPura("3")).toBe(3);
    expect(paginaValidaPura("-1")).toBe(1);
    expect(paginaValidaPura("abc")).toBe(1);
    expect(paginaValidaPura("99999")).toBe(1);
  });
});
