import { describe, expect, it } from "vitest";
import type { NodoTipTap } from "@/lib/notas/documento";
import { descripcionEfectiva, enlacesInternos, normalizarSeo, revisarSeo, seoSinRojos, tituloSeoEfectivo, type DatosSeo } from "@/lib/notas/seo";

const parrafo = (texto: string, href?: string): NodoTipTap => ({
  type: "paragraph",
  content: [{ type: "text", text: texto, ...(href ? { marks: [{ type: "link", attrs: { href } }] } : {}) }],
});
const h2 = (texto: string): NodoTipTap => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: texto }] });

const desc = "El pleno del Congreso aprobó el presupuesto Tabasco 2027 con 25 votos a favor y 10 en contra; incluye más recursos para agua y salud en los municipios.";

const base: DatosSeo = {
  titular: "Aprueban el presupuesto de Tabasco 2027 en el Congreso",
  bajada: "La votación fue de 25 a 10.",
  seoTitulo: "Presupuesto Tabasco 2027: el Congreso lo aprueba",
  seoDescripcion: desc,
  palabraClave: "presupuesto Tabasco 2027",
  palabrasSecundarias: ["Congreso de Tabasco", "qué es el presupuesto"],
  cuerpo: {
    type: "doc",
    content: [
      parrafo("El presupuesto Tabasco 2027 se aprobó este martes."),
      h2("Qué cambia en el Congreso de Tabasco"),
      parrafo("Como informamos", "/congresos/la-iniciativa"),
      parrafo("Ver ficha", "https://media.vertexapp.org/tema/presupuesto"),
    ],
  },
  imagenAlt: "Pleno durante la votación del presupuesto Tabasco 2027",
  canibalizacion: null,
  sitio: "https://media.vertexapp.org",
};

const nivel = (d: DatosSeo, clave: string) => revisarSeo(d).find((r) => r.clave === clave)?.nivel;

describe("semáforo SEO (12.2)", () => {
  it("una nota bien armada sale toda en verde", () => {
    expect(revisarSeo(base).filter((r) => r.nivel !== "verde")).toEqual([]);
    expect(seoSinRojos(revisarSeo(base))).toBe(true);
  });

  it("sin palabra clave: rojo y bloquea", () => {
    const r = revisarSeo({ ...base, palabraClave: " " });
    expect(r.find((x) => x.clave === "palabra_clave")?.nivel).toBe("rojo");
    expect(seoSinRojos(r)).toBe(false);
  });

  it("título de más de 65 caracteres: rojo; palabra clave fuera de los primeros 60: amarillo", () => {
    expect(nivel({ ...base, seoTitulo: "x".repeat(66) }, "titulo")).toBe("rojo");
    expect(nivel({ ...base, seoTitulo: `${"a".repeat(40)} presupuesto Tabasco 2027` }, "titulo")).toBe("amarillo");
  });

  it("sin título SEO usa el titular", () => {
    expect(tituloSeoEfectivo({ seoTitulo: "", titular: "Titular" })).toBe("Titular");
  });

  it("descripción: vacía es rojo; fuera de 140–160 o sin la palabra clave, amarillo; vacía usa la bajada", () => {
    expect(nivel({ ...base, seoDescripcion: null, bajada: null }, "descripcion")).toBe("rojo");
    expect(nivel({ ...base, seoDescripcion: "Corta, con presupuesto Tabasco 2027" }, "descripcion")).toBe("amarillo");
    expect(nivel({ ...base, seoDescripcion: desc.replace("presupuesto Tabasco 2027", "gasto del año próximo") }, "descripcion")).toBe("amarillo");
    expect(descripcionEfectiva({ seoDescripcion: "", bajada: "La bajada" })).toBe("La bajada");
  });

  it("compara sin acentos ni mayúsculas", () => {
    expect(normalizarSeo("  Reforma  JUDICIAL en el Senado ")).toBe("reforma judicial en el senado");
    expect(nivel({ ...base, palabraClave: "PRESUPUESTO tabasco 2027" }, "primer_parrafo")).toBe("verde");
    expect(normalizarSeo("Paraíso")).toBe(normalizarSeo("paraiso"));
  });

  it("primer párrafo, H2 con secundaria, alt de la imagen: avisos en amarillo", () => {
    const sinNada: DatosSeo = { ...base, cuerpo: { type: "doc", content: [parrafo("Otra cosa.")] }, imagenAlt: "Foto" };
    expect(nivel(sinNada, "primer_parrafo")).toBe("amarillo");
    expect(nivel(sinNada, "subtitulos")).toBe("amarillo");
    expect(nivel(sinNada, "imagen_alt")).toBe("amarillo");
    expect(nivel(sinNada, "enlaces")).toBe("amarillo");
  });

  it("cuenta enlaces internos relativos, absolutos del portal y cajas de contexto; no los externos", () => {
    const doc: NodoTipTap = {
      type: "doc",
      content: [
        parrafo("a", "/tema/agua"),
        parrafo("b", "https://otro-medio.com/nota"),
        parrafo("c", "//evil.example/x"),
        { type: "cajaContexto", attrs: { titulo: "Antes", url: "/congresos/antes" } },
      ],
    };
    expect(enlacesInternos(doc, "https://media.vertexapp.org")).toBe(2);
  });

  it("canibalización: aviso con el titular de la otra nota", () => {
    const r = revisarSeo({ ...base, canibalizacion: { titular: "Otra nota", ruta: "/congresos/otra" } });
    const c = r.find((x) => x.clave === "canibalizacion");
    expect(c?.nivel).toBe("amarillo");
    expect(c?.detalle).toContain("Otra nota");
    expect(seoSinRojos(r)).toBe(true);
  });
});
