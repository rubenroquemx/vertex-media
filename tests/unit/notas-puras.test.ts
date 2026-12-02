import { describe, expect, it } from "vitest";
import {
  contarPalabras,
  esquemaDocumento,
  marcasPendientes,
  textoPlano,
  tiempoLectura,
  type NodoTipTap,
} from "@/lib/notas/documento";
import { checklistAprobado, revisarChecklist, type DatosChecklist } from "@/lib/notas/checklist";

const doc: NodoTipTap = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Lo que aprobó el Congreso" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "El pleno aprobó " },
        { type: "text", text: "la reforma", marks: [{ type: "bold" }] },
        { type: "text", text: " con 25 votos." },
      ],
    },
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Punto uno" }] }] }] },
    { type: "cajaVerificacion", attrs: { veredicto: "Engañoso", declaracion: "Bajó el desempleo" } },
  ],
};

describe("documento de la nota", () => {
  it("valida la estructura y rechaza nodos desconocidos", () => {
    expect(esquemaDocumento.safeParse(doc).success).toBe(true);
    expect(esquemaDocumento.safeParse({ type: "doc", content: [{ type: "script", text: "x" }] }).success).toBe(false);
    expect(esquemaDocumento.safeParse({ type: "paragraph" }).success).toBe(false);
  });

  it("saca el texto plano por bloques", () => {
    const t = textoPlano(doc);
    expect(t).toContain("Lo que aprobó el Congreso");
    expect(t).toContain("El pleno aprobó la reforma con 25 votos.");
    expect(t).toContain("Punto uno");
    expect(t).toContain("Engañoso");
  });

  it("cuenta palabras y tiempo de lectura", () => {
    expect(contarPalabras("El pleno aprobó — la reforma 2027")).toBe(6);
    expect(tiempoLectura("palabra ".repeat(600))).toBe(3);
    expect(tiempoLectura("")).toBe(1);
  });

  it("encuentra marcas pendientes", () => {
    expect(marcasPendientes("Hubo [VERIFICAR: cifra] votos", null, "[FALTA: qué sigue]")).toEqual([
      "[VERIFICAR: cifra]",
      "[FALTA: qué sigue]",
    ]);
  });
});

describe("checklist de publicación", () => {
  const completa: DatosChecklist = {
    titular: "Congreso de Tabasco aprueba la reforma electoral",
    bajada: "La votación fue de 25 a 10.",
    quePaso: "Se aprobó.",
    porQueImporta: "Cambia las reglas de 2027.",
    queSigue: "Publicación en el Periódico Oficial.",
    cuerpoTexto: "Texto de la nota.",
    cobertura: "TABASCO",
    tipo: "INFORMACION",
    seccionId: "s1",
    numEtiquetas: 2,
    imagen: { alt: "Pleno del Congreso", credito: "Foto: Congreso de Tabasco", origen: "OFICIAL", ancho: 1600 },
    bloques: [{ tipo: "puntosClave", titulo: "", puntos: ["Uno", "Dos", "Tres"] }],
    palabrasPropias: 320,
    esBreve: false,
    queFaltaSaber: null,
    seo: [{ clave: "palabra_clave", texto: "Palabra clave principal", nivel: "verde" }],
  };

  it("aprueba una nota completa", () => {
    expect(checklistAprobado(revisarChecklist(completa))).toBe(true);
  });

  it.each<[string, Partial<DatosChecklist>]>([
    ["titular largo", { titular: "x".repeat(111) }],
    ["sin título", { titular: "Sin título" }],
    ["sin bajada", { bajada: " " }],
    ["sin qué sigue", { queSigue: null }],
    ["imagen chica", { imagen: { alt: "a", credito: "c", origen: "PROPIA", ancho: 800 } }],
    ["imagen sin crédito", { imagen: { alt: "a", credito: "", origen: "PROPIA", ancho: 1600 } }],
    ["sin imagen", { imagen: null }],
    ["sin etiquetas", { numEtiquetas: 0 }],
    ["sin tipo", { tipo: null }],
    ["sin sección", { seccionId: null }],
    ["con [VERIFICAR]", { cuerpoTexto: "Fueron [VERIFICAR] votos" }],
    ["con [FALTA]", { queSigue: "[FALTA: fecha]" }],
    ["SEO en rojo", { seo: [{ clave: "palabra_clave", texto: "Palabra clave principal", nivel: "rojo" }] }],
  ])("bloquea: %s", (_, cambio) => {
    expect(checklistAprobado(revisarChecklist({ ...completa, ...cambio }))).toBe(false);
  });
});
