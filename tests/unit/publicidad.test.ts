import { describe, expect, it } from "vitest";
import { anunciosPara, conUtm, elegirAviso, espaciosEnTexto, leerCodigoAdsense, urlVertexValida, type AnuncioVigente, type AvisoVertex } from "@/lib/publicidad";

const anuncio = (extra: Partial<AnuncioVigente>): AnuncioVigente => ({
  id: "a",
  espacio: "portada-superior",
  tipo: "IMAGEN",
  version: "TODAS",
  cobertura: null,
  seccionesExcluidas: [],
  inicio: null,
  fin: null,
  creado: "2026-12-01T00:00:00Z",
  ...extra,
});

describe("espacios de publicidad (10.6)", () => {
  const ahora = new Date("2026-12-10T12:00:00Z");

  it("vacío si no hay nada vigente", () => {
    expect(anunciosPara([], "portada-superior", {}, ahora)).toEqual([]);
    expect(anunciosPara([anuncio({ fin: "2026-12-09T00:00:00Z" })], "portada-superior", {}, ahora)).toEqual([]);
    expect(anunciosPara([anuncio({ inicio: "2026-12-11T00:00:00Z" })], "portada-superior", {}, ahora)).toEqual([]);
  });

  it("respeta cobertura y secciones excluidas", () => {
    const tab = anuncio({ id: "t", cobertura: "TABASCO", seccionesExcluidas: ["opinion"] });
    expect(anunciosPara([tab], "portada-superior", { cobertura: "NACIONAL" }, ahora)).toEqual([]);
    expect(anunciosPara([tab], "portada-superior", { cobertura: "TABASCO", seccion: "opinion" }, ahora)).toEqual([]);
    expect(anunciosPara([tab], "portada-superior", { cobertura: "TABASCO", seccion: "congresos" }, ahora)).toEqual([tab]);
  });

  it("uno para todas las pantallas, o uno de escritorio y uno de móvil", () => {
    const e = anuncio({ id: "e", version: "ESCRITORIO" });
    const m = anuncio({ id: "m", version: "MOVIL" });
    expect(anunciosPara([e, m], "portada-superior", {}, ahora).map((a) => a.id)).toEqual(["e", "m"]);
    expect(anunciosPara([e, m, anuncio({ id: "t" })], "portada-superior", {}, ahora).map((a) => a.id)).toEqual(["t"]);
  });

  it("en el texto: uno tras el 3.er párrafo; el segundo solo con 9 o más y si no es Breve", () => {
    expect(espaciosEnTexto(2, false)).toEqual([]);
    expect(espaciosEnTexto(8, false).map((x) => x.espacio)).toEqual(["nota-cuerpo-1"]);
    expect(espaciosEnTexto(9, false)).toEqual([
      { espacio: "nota-cuerpo-1", despuesDe: 3 },
      { espacio: "nota-cuerpo-2", despuesDe: 7 },
    ]);
    expect(espaciosEnTexto(12, true).map((x) => x.espacio)).toEqual(["nota-cuerpo-1"]);
  });

  it("AdSense: solo código de Google y de la cuenta configurada; se guarda el número de bloque", () => {
    const bueno = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456" crossorigin="anonymous"></script>
<ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-1234567890123456" data-ad-slot="9876543210" data-ad-format="auto"></ins>
<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>`;
    expect(leerCodigoAdsense(bueno, "ca-pub-1234567890123456")).toEqual({ slot: "9876543210" });
    expect(leerCodigoAdsense(bueno, "ca-pub-0000000000000000")).toHaveProperty("error");
    expect(leerCodigoAdsense(bueno, undefined)).toHaveProperty("error");
    expect(leerCodigoAdsense(bueno.replace("pagead2.googlesyndication.com", "malo.example"), "ca-pub-1234567890123456")).toHaveProperty("error");
    expect(leerCodigoAdsense(`${bueno}<img src=x onerror="alert(1)">`, "ca-pub-1234567890123456")).toHaveProperty("error");
  });
});

describe("avisos Datos en Vertex (10.7)", () => {
  const avisos: AvisoVertex[] = [
    { id: "s", coincidencia: "SECCION", valor: "elecciones-2027", texto: "S", textoBoton: "Ver", url: "https://vertexapp.org/a", prioridad: 0 },
    { id: "m", coincidencia: "MUNICIPIO", valor: "nacajuca", texto: "M", textoBoton: "Ver", url: "https://vertexapp.org/b", prioridad: 0 },
    { id: "e", coincidencia: "ETIQUETA", valor: "laura-mendez", texto: "E", textoBoton: "Ver", url: "https://vertexapp.org/c", prioridad: 0 },
  ];
  it("máximo uno: la etiqueta gana al municipio y a la sección; la prioridad manda", () => {
    const nota = { tipo: "INFORMACION", etiquetas: ["laura-mendez"], municipio: "nacajuca", seccion: "elecciones-2027" };
    expect(elegirAviso(avisos, nota)?.id).toBe("e");
    expect(elegirAviso([...avisos, { ...avisos[0]!, id: "s2", prioridad: 5 }], nota)?.id).toBe("s2");
    expect(elegirAviso(avisos, { ...nota, etiquetas: [], municipio: null, seccion: "congresos" })).toBeNull();
  });
  it("nunca en Opinión", () => {
    expect(elegirAviso(avisos, { tipo: "OPINION", etiquetas: ["laura-mendez"], municipio: null, seccion: null })).toBeNull();
  });
  it("solo enlaces a la app de Vertex, con UTM", () => {
    expect(urlVertexValida("https://vertexapp.org/municipios/nacajuca")).toBe(true);
    expect(urlVertexValida("https://datos.vertexapp.org/x")).toBe(true);
    expect(urlVertexValida("https://media.vertexapp.org/x")).toBe(false);
    expect(urlVertexValida("http://vertexapp.org/x")).toBe(false);
    expect(urlVertexValida("https://vertexapp.org.malo.com/x")).toBe(false);
    expect(conUtm("https://vertexapp.org/a?x=1", { medio: "nota-aviso", campana: "congresos", contenido: "id1" })).toBe(
      "https://vertexapp.org/a?x=1&utm_source=noticias&utm_medium=nota-aviso&utm_campaign=congresos&utm_content=id1",
    );
  });
});
