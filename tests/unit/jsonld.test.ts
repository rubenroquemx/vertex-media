import { describe, expect, it } from "vitest";
import { migas, notaNewsArticle, persona, serializarJsonLd, sitioWeb, verificaciones, type DatosMedio, type NotaJsonLd } from "@/lib/seo/jsonld";

const medio: DatosMedio = { sitio: "https://media.vertexapp.org", nombre: "Vertex", logo: "/apple-icon.png", redes: ["https://x.com/vertex"] };

const nota: NotaJsonLd = {
  ruta: "/congresos/reforma-electoral",
  titular: "El Congreso de Tabasco aprueba la reforma electoral",
  descripcion: "La votación fue de 25 a 10.",
  publicadaEn: "2026-12-02T18:00:00.000Z",
  actualizadaEn: null,
  imagenes: ["/media/abc/16x9-1200.webp", "/media/abc/4x3-1200.webp", "/media/abc/1x1-1200.webp"],
  autor: { nombre: "Rubén Roque", ruta: "/autor/ruben", cargo: "Director" },
  seccion: "Congresos",
  palabras: ["reforma electoral Tabasco", "Congreso"],
  tipo: "INFORMACION",
  cuerpo: { type: "doc", content: [] },
};

describe("JSON-LD (12.3)", () => {
  it("NewsArticle con URLs absolutas, imágenes en 3 proporciones, autor con su página y el medio como editor", () => {
    const j = notaNewsArticle(medio, nota);
    expect(j["@type"]).toBe("NewsArticle");
    expect(j.url).toBe("https://media.vertexapp.org/congresos/reforma-electoral");
    expect(j.image).toEqual([
      "https://media.vertexapp.org/media/abc/16x9-1200.webp",
      "https://media.vertexapp.org/media/abc/4x3-1200.webp",
      "https://media.vertexapp.org/media/abc/1x1-1200.webp",
    ]);
    expect(j.dateModified).toBe(nota.publicadaEn);
    expect(j.author).toEqual([expect.objectContaining({ "@type": "Person", url: "https://media.vertexapp.org/autor/ruben" })]);
    expect(j.publisher).toMatchObject({ "@type": "NewsMediaOrganization", logo: { url: "https://media.vertexapp.org/apple-icon.png" } });
    expect(j.keywords).toBe("reforma electoral Tabasco, Congreso");
  });

  it("Opinión y Análisis usan su tipo; el titular se corta a 110 caracteres", () => {
    expect(notaNewsArticle(medio, { ...nota, tipo: "OPINION" })["@type"]).toBe("OpinionNewsArticle");
    expect(notaNewsArticle(medio, { ...nota, tipo: "ANALISIS" })["@type"]).toBe("AnalysisNewsArticle");
    expect(String(notaNewsArticle(medio, { ...nota, titular: "x".repeat(130) }).headline)).toHaveLength(110);
  });

  it("WebSite con búsqueda y migas numeradas", () => {
    const w = sitioWeb(medio);
    expect(w.potentialAction).toMatchObject({ target: { urlTemplate: "https://media.vertexapp.org/buscar?q={search_term_string}" } });
    const m = migas(medio.sitio, [
      { nombre: "Inicio", ruta: "/" },
      { nombre: "Congresos", ruta: "/congresos" },
    ]);
    expect(m.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Inicio", item: "https://media.vertexapp.org/" },
      { "@type": "ListItem", position: 2, name: "Congresos", item: "https://media.vertexapp.org/congresos" },
    ]);
  });

  it("Person sin campos vacíos", () => {
    expect(persona(medio.sitio, { nombre: "Ana", ruta: "/tema/ana" })).toEqual({
      "@context": "https://schema.org",
      "@type": "Person",
      name: "Ana",
      url: "https://media.vertexapp.org/tema/ana",
    });
  });

  it("ClaimReview solo en verificaciones y por cada caja con veredicto y declaración", () => {
    const cuerpo = {
      type: "doc",
      content: [
        { type: "cajaVerificacion", attrs: { veredicto: "FALSO", declaracion: "Tabasco no tiene deuda", explicacion: "Sí tiene." } },
        { type: "cajaVerificacion", attrs: { veredicto: "", declaracion: "Sin veredicto" } },
      ],
    };
    expect(verificaciones(medio, { ...nota, cuerpo })).toEqual([]);
    const v = verificaciones(medio, { ...nota, tipo: "VERIFICACION", cuerpo });
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ "@type": "ClaimReview", claimReviewed: "Tabasco no tiene deuda", reviewRating: { alternateName: "Falso", ratingValue: 1 } });
  });

  it("serializa sin poder cerrar la etiqueta <script>", () => {
    const t = serializarJsonLd({ headline: "</script><script>alert(1)</script> & más" });
    expect(t).not.toContain("<");
    expect(t).not.toContain(">");
    expect(JSON.parse(t)).toEqual({ headline: "</script><script>alert(1)</script> & más" });
  });
});
