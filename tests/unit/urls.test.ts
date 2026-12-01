import { describe, expect, it } from "vitest";
import { enlaceSeguro, urlIncrustacion } from "@/lib/notas/urls";

describe("URLs del cuerpo de la nota", () => {
  it("solo deja pasar http(s), mailto y rutas internas", () => {
    expect(enlaceSeguro("https://inegi.org.mx/x")).toBe("https://inegi.org.mx/x");
    expect(enlaceSeguro("/congresos/nota")).toBe("/congresos/nota");
    expect(enlaceSeguro("javascript:alert(1)")).toBeNull();
    expect(enlaceSeguro("data:text/html,x")).toBeNull();
    expect(enlaceSeguro("//evil.example")).toBeNull();
    expect(enlaceSeguro(42)).toBeNull();
  });

  it("convierte videos permitidos y rechaza el resto", () => {
    expect(urlIncrustacion("https://www.youtube.com/watch?v=dQw4w9WgXcQ")?.src).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    expect(urlIncrustacion("https://youtu.be/dQw4w9WgXcQ")?.plataforma).toBe("YouTube");
    expect(urlIncrustacion("https://x.com/usuario/status/1234567890")?.src).toContain("id=1234567890");
    expect(urlIncrustacion("https://evil.example/watch?v=x")).toBeNull();
    expect(urlIncrustacion("http://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(urlIncrustacion("https://www.youtube.com/watch?v=<script>")).toBeNull();
  });
});
