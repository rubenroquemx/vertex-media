import { describe, expect, it } from "vitest";
import {
  bloquesValidos,
  bloqueVacio,
  erroresBloques,
  esquemaBloque,
  porcentajeDeBarra,
  textoBloques,
  TIPOS_BLOQUE,
} from "@/lib/notas/bloques";
import { contarEnfoques, palabrasPropias, sinCitas, textoImpacto } from "@/lib/notas/lectura";
import { checklistAprobado, revisarChecklist, type DatosChecklist } from "@/lib/notas/checklist";
import type { NodoTipTap } from "@/lib/notas/documento";
import { MAPA_MUNICIPIOS } from "@/lib/municipios";
import { slugSimple } from "@/lib/slug";

const error = (b: unknown) => {
  const r = esquemaBloque.safeParse(b);
  return r.success ? null : r.error.issues[0]?.message;
};

describe("bloques infográficos (10.5)", () => {
  it("un bloque vacío de cada tipo existe en la biblioteca y no pasa hasta llenarse", () => {
    for (const t of TIPOS_BLOQUE) {
      expect(bloqueVacio(t).tipo).toBe(t);
    }
    expect(error(bloqueVacio("cifras"))).toBeTruthy();
  });

  it("solo acepta tipos de la biblioteca fija", () => {
    expect(error({ tipo: "pastel", datos: [] })).toBeTruthy();
  });

  it("En cifras: de 2 a 4 números y cada uno con fuente", () => {
    const cifra = { valor: 1200, unidad: "mdp", descripcion: "Presupuesto", fuente: "Gaceta" };
    expect(error({ tipo: "cifras", cifras: [cifra] })).toMatch(/2 a 4/);
    expect(error({ tipo: "cifras", cifras: [cifra, { ...cifra, fuente: "" }] })).toBeTruthy();
    expect(error({ tipo: "cifras", cifras: [cifra, cifra] })).toBeNull();
  });

  it("Comparativa: barras desde cero y porcentajes que suman 100 cuando son partes de un todo", () => {
    const base = { tipo: "comparativa", titulo: "Votos", unidad: "%", fuente: "INE" };
    expect(error({ ...base, barras: [{ etiqueta: "A", valor: -5 }, { etiqueta: "B", valor: 10 }] })).toMatch(/cero/);
    expect(error({ ...base, partesDeUnTodo: true, barras: [{ etiqueta: "A", valor: 40 }, { etiqueta: "B", valor: 40 }] })).toMatch(/suman 80/);
    expect(error({ ...base, partesDeUnTodo: true, barras: [{ etiqueta: "A", valor: 60 }, { etiqueta: "B", valor: 40 }] })).toBeNull();
    expect(porcentajeDeBarra(25, 100)).toBe(25);
    expect(porcentajeDeBarra(-3, 100)).toBe(0);
  });

  it("Votación: el desglose por partido debe sumar los totales", () => {
    const v = { tipo: "votacion", titulo: "Pleno", aFavor: 4, enContra: 2, abstenciones: 1, fuente: "Congreso" };
    expect(error(v)).toBeNull();
    expect(
      error({ ...v, partidos: [{ partido: "A", aFavor: 3, enContra: 2, abstenciones: 1 }] }),
    ).toMatch(/3 a favor, pero el total dice 4/);
    expect(error({ ...v, partidos: [{ partido: "A", color: "rojo", aFavor: 4, enContra: 2, abstenciones: 1 }] })).toMatch(/#8A1538/);
  });

  it("Quién dijo qué: citas de máximo 25 palabras y una postura de cada lado", () => {
    const cita = (postura: string, texto = "Es una buena reforma") => ({ texto, nombre: "X", cargo: "Diputada", postura, fuente: "Sesión" });
    expect(error({ tipo: "quienDijo", citas: [cita("a_favor"), cita("a_favor")] })).toMatch(/cada lado/);
    expect(error({ tipo: "quienDijo", citas: [cita("a_favor"), cita("en_contra")] })).toBeNull();
    expect(error({ tipo: "quienDijo", citas: [cita("otra", "una ".repeat(26)), cita("otra")] })).toMatch(/25 palabras/);
  });

  it("Línea de tiempo: de 3 a 6 hitos y enlaces solo a notas del portal", () => {
    const h = { fecha: "2026-03-12", texto: "Se presenta" };
    expect(error({ tipo: "lineaTiempo", hitos: [h, h] })).toMatch(/3 a 6/);
    expect(error({ tipo: "lineaTiempo", hitos: [h, h, { ...h, enlace: "https://otro.com/x" }] })).toMatch(/este portal/);
    expect(error({ tipo: "lineaTiempo", hitos: [h, h, { ...h, enlace: "/congresos/una-nota" }] })).toBeNull();
  });

  it("Proceso: la etapa actual existe", () => {
    expect(error({ tipo: "proceso", titulo: "Iniciativa", etapas: ["A", "B"], actual: 2 })).toMatch(/etapa actual/);
  });

  it("bloquesValidos descarta los incompletos y textoBloques junta su texto para buscar [VERIFICAR]", () => {
    const bueno = { tipo: "puntosClave", puntos: ["Uno", "Dos", "Tres [VERIFICAR]"] };
    expect(bloquesValidos([bueno, { tipo: "cifras", cifras: [] }, "basura"])).toHaveLength(1);
    expect(textoBloques([bueno])).toContain("[VERIFICAR]");
    expect(erroresBloques([bueno, { tipo: "cifras", cifras: [] }])).toEqual([null, expect.any(String)]);
  });

  it("el mapa usa los mismos slugs que los 17 municipios sembrados", () => {
    expect(MAPA_MUNICIPIOS).toHaveLength(17);
    for (const m of MAPA_MUNICIPIOS) expect(slugSimple(m.nombre)).toBe(m.slug);
  });
});

describe("palabras propias (10.5)", () => {
  const p = (t: string): NodoTipTap => ({ type: "paragraph", content: [{ type: "text", text: t }] });

  it("no cuenta lo que va entre comillas ni las citas destacadas", () => {
    expect(sinCitas("Dijo “esto no se queda así” y se fue")).not.toContain("queda");
    const doc: NodoTipTap = {
      type: "doc",
      content: [
        p("El pleno aprobó la reforma con 25 votos."), // 8
        p('La diputada dijo "no estamos de acuerdo" al votar.'), // 5 (sin la cita)
        { type: "citaDestacada", content: [{ type: "text", text: "Una cita larga que no es nuestra" }] },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Qué sigue" }] }, // 2
      ],
    };
    expect(palabrasPropias(doc)).toBe(15);
  });
});

describe("La lectura de Vertex (10.4)", () => {
  it("la barra de medios solo aparece con 3 fuentes clasificadas o más", () => {
    expect(contarEnfoques(["FAVORABLE", "CRITICO"])).toBeNull();
    expect(contarEnfoques(["FAVORABLE", "FAVORABLE", "NEUTRAL", "CRITICO"])).toEqual({
      total: 4,
      favorable: 2,
      neutral: 1,
      critico: 1,
      inclinacion: "favorable",
    });
    expect(contarEnfoques(["FAVORABLE", "CRITICO", "NEUTRAL"])?.inclinacion).toBeNull();
  });

  it("texto equivalente para lectores de pantalla", () => {
    expect(textoImpacto("Tabasco", 3)).toBe("Impacto en Tabasco: 3 de 5");
  });
});

describe("checklist de la Fase 2", () => {
  const base: DatosChecklist = {
    titular: "Congreso de Tabasco aprueba presupuesto de agua",
    bajada: "La votación fue de 4 a 2.",
    quePaso: "Se aprobó.",
    porQueImporta: "Define las obras de agua del año.",
    queSigue: "Votación en el pleno.",
    cuerpoTexto: "Texto.",
    cobertura: "TABASCO",
    tipo: "INFORMACION",
    seccionId: "s",
    numEtiquetas: 1,
    imagen: { alt: "Pleno", credito: "Foto: Vertex", origen: "PROPIA", ancho: 1600 },
    bloques: [{ tipo: "puntosClave", puntos: ["Uno", "Dos", "Tres"] }],
    palabrasPropias: 320,
    esBreve: false,
    queFaltaSaber: null,
    seo: [],
  };
  const falla = (cambios: Partial<DatosChecklist>) =>
    revisarChecklist({ ...base, ...cambios })
      .filter((x) => x.bloquea && !x.ok)
      .map((x) => x.clave);

  it("una nota completa pasa", () => {
    expect(checklistAprobado(revisarChecklist(base))).toBe(true);
  });

  it("menos de 300 palabras propias solo pasa como Breve", () => {
    expect(falla({ palabrasPropias: 120 })).toEqual(["palabras"]);
    expect(falla({ palabrasPropias: 120, esBreve: true })).toEqual([]);
  });

  it("las notas de Información necesitan un bloque completo; las de Opinión no", () => {
    expect(falla({ bloques: [] })).toEqual(["bloques"]);
    expect(falla({ bloques: [], tipo: "OPINION" })).toEqual([]);
    expect(falla({ bloques: [...base.bloques, { tipo: "cifras", cifras: [] }] })).toEqual(["bloques_validos"]);
  });

  it("'Por qué te importa' de máximo 200 caracteres y marcas en bloques bloquean", () => {
    expect(falla({ porQueImporta: "x".repeat(201) })).toEqual(["por_que"]);
    expect(falla({ bloques: [{ tipo: "puntosClave", puntos: ["Uno", "Dos", "[VERIFICAR] tres"] }] })).toEqual(["marcas"]);
    expect(falla({ queFaltaSaber: "[FALTA: fecha]" })).toEqual(["marcas"]);
  });
});
