import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cargarPortada, esquemaPortada, guardarConfigPortada, verificacionDe } from "@/server/portal/portada";
import { hayBase, prismaPruebas, vaciar } from "./ayuda";

/** Portada (SPEC 10): lo que elige el editor, con respaldo automático y solo notas publicadas. */
describe.skipIf(!hayBase)("portada (integración)", () => {
  const prisma = hayBase ? prismaPruebas() : (undefined as never);
  let ids: string[];

  beforeEach(async () => {
    await vaciar(prisma);
    const autor = await prisma.user.create({ data: { email: "a@x.test", nombre: "Ana", slug: "ana", rol: "EDITOR" } });
    const sec = await prisma.section.create({ data: { nombre: "Congresos", slug: "congresos" } });
    const base = Date.UTC(2026, 11, 1, 12);
    ids = [];
    for (let i = 0; i < 6; i++) {
      const n = await prisma.article.create({
        data: {
          titular: `Nota ${i}`,
          slug: `nota-${i}`,
          autorId: autor.id,
          seccionId: sec.id,
          estado: "PUBLICADA",
          publicadaEn: new Date(base - i * 3600_000),
          cobertura: i % 2 ? "TABASCO" : "NACIONAL",
          tipo: i === 5 ? "VERIFICACION" : "INFORMACION",
          cuerpo:
            i === 5
              ? { type: "doc", content: [{ type: "cajaVerificacion", attrs: { veredicto: "FALSO", declaracion: "El agua es gratis" } }] }
              : { type: "doc", content: [] },
        },
      });
      ids.push(n.id);
    }
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("sin configurar: la más reciente es la principal y Lo esencial sale de las siguientes", async () => {
    const p = await cargarPortada(prisma, []);
    expect(p.principal?.titular).toBe("Nota 0");
    expect(p.esencial.map((e) => e.linea)).toEqual(["Nota 1", "Nota 2", "Nota 3", "Nota 4", "Nota 5"]);
    expect(p.enVivo).toBeNull();
    expect(p.ultimas.some((n) => n.id === ids[0])).toBe(false);
    expect(p.verificamos[0]).toMatchObject({ veredicto: "FALSO", declaracion: "El agua es gratis" });
  });

  it("respeta lo que elige el editor y se salta notas que ya no están publicadas", async () => {
    await guardarConfigPortada(
      esquemaPortada.parse({
        principalId: ids[3],
        esencial: [
          { id: ids[4], linea: "Línea <b>corta</b>" },
          { id: ids[2], linea: "" },
        ],
        enVivo: { activo: true, texto: "Sesión en curso", enlace: "/congresos/nota-0" },
      }),
      prisma,
    );
    let p = await cargarPortada(prisma, []);
    expect(p.principal?.titular).toBe("Nota 3");
    expect(p.esencial.map((e) => e.linea)).toEqual(["Línea corta", "Nota 2"]);
    expect(p.enVivo).toEqual({ activo: true, texto: "Sesión en curso", enlace: "/congresos/nota-0" });
    // Se retira la principal: vuelve la más reciente.
    await prisma.article.update({ where: { id: ids[3] }, data: { estado: "RETIRADA" } });
    p = await cargarPortada(prisma, []);
    expect(p.principal?.titular).toBe("Nota 0");
  });

  it("no acepta enlaces peligrosos en la franja En vivo", () => {
    expect(esquemaPortada.safeParse({ enVivo: { activo: true, texto: "x", enlace: "javascript:alert(1)" } }).success).toBe(false);
  });

  it("verificacionDe encuentra la primera caja de verificación", () => {
    expect(verificacionDe({ type: "doc", content: [{ type: "paragraph" }] })).toBeNull();
    expect(
      verificacionDe({ type: "doc", content: [{ type: "cajaVerificacion", attrs: { veredicto: "ENGANOSO", declaracion: "Dijo X" } }] }),
    ).toEqual({ veredicto: "ENGANOSO", declaracion: "Dijo X" });
  });
});
