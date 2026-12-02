import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { alta, baja, confirmar, enviarSintesis, esquemaAlta, tokenBajaDe, type Contexto, type CorreoBoletin } from "@/server/boletin/servicio";
import { hayBase, prismaPruebas, vaciar } from "./ayuda";

/** Boletín con doble confirmación, baja en un clic con borrado real y envío de lunes a viernes (16.2, 13). */
describe.skipIf(!hayBase)("boletín (integración)", () => {
  const prisma = hayBase ? prismaPruebas() : (undefined as never);
  let enviados: CorreoBoletin[];
  let reloj: number;
  const ctx = (): Contexto => ({
    db: prisma,
    enviar: async (c) => {
      enviados.push(c);
      return true;
    },
    url: (r) => `https://media.vertexapp.org${r}`,
    medio: "Vertex",
    secreto: "s".repeat(64),
    ahora: () => new Date(reloj),
  });
  const datos = (extra: Record<string, unknown> = {}) =>
    esquemaAlta.parse({ email: "Lectora@Correo.MX", coberturas: ["TABASCO"], t: reloj - 10_000, ...extra });
  const tokenDe = (c: CorreoBoletin) => /token=([A-Za-z0-9_-]+)/.exec(c.texto)![1]!;

  beforeEach(async () => {
    await vaciar(prisma);
    enviados = [];
    reloj = Date.UTC(2026, 11, 1, 13, 0, 0); // martes 1 de diciembre, 7:00 de CDMX
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("alta → correo de confirmación → confirmar (una sola vez) → bienvenida con baja", async () => {
    await alta(ctx(), datos());
    const s = await prisma.subscriber.findUniqueOrThrow({ where: { email: "lectora@correo.mx" } });
    expect(s.confirmado).toBe(false);
    expect(enviados[0]!.asunto).toContain("Confirma");
    const token = tokenDe(enviados[0]!);
    // El token no se guarda en claro.
    expect(s.tokenConfirmacion).not.toBe(token);
    expect(await confirmar(ctx(), token)).toBe(true);
    expect(await confirmar(ctx(), token)).toBe(false);
    expect((await prisma.subscriber.findUniqueOrThrow({ where: { id: s.id } })).confirmado).toBe(true);
    expect(enviados[1]!.cabeceras?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });

  it("el enlace vence a las 48 horas", async () => {
    await alta(ctx(), datos());
    reloj += 49 * 3600_000;
    expect(await confirmar(ctx(), tokenDe(enviados[0]!))).toBe(false);
  });

  it("robots: campo trampa o envío en menos de 2.5 s no crean nada (y responden igual)", async () => {
    await alta(ctx(), datos({ sitio_web: "spam.com" }));
    await alta(ctx(), datos({ t: reloj - 500 }));
    expect(await prisma.subscriber.count()).toBe(0);
    expect(enviados).toHaveLength(0);
  });

  it("si ya está confirmado no se le manda nada, pero se suman coberturas y temas", async () => {
    await alta(ctx(), datos());
    await confirmar(ctx(), tokenDe(enviados[0]!));
    enviados = [];
    await alta(ctx(), datos({ coberturas: ["NACIONAL"], tema: "presupuesto-2027" }));
    expect(enviados).toHaveLength(0);
    const s = await prisma.subscriber.findUniqueOrThrow({ where: { email: "lectora@correo.mx" } });
    expect(s.coberturas.sort()).toEqual(["NACIONAL", "TABASCO"]);
    expect(s.temas).toEqual(["presupuesto-2027"]);
  });

  it("baja: borra el correo de verdad; el enlace es el mismo en todos los boletines", async () => {
    await alta(ctx(), datos());
    await confirmar(ctx(), tokenDe(enviados[0]!));
    const token = tokenBajaDe("s".repeat(64), "lectora@correo.mx");
    expect(enviados[1]!.texto).toContain(`/boletin/baja?token=${token}`);
    expect(await baja(ctx(), token)).toBe(true);
    expect(await prisma.subscriber.count()).toBe(0);
    expect(await baja(ctx(), token)).toBe(false);
  });

  it("síntesis: cada quien su cobertura y sus temas; una vez al día; nada en fin de semana ni sin notas", async () => {
    const u = await prisma.user.create({ data: { email: "e@x.test", nombre: "E", slug: "e", rol: "EDITOR" } });
    const sec = await prisma.section.create({ data: { nombre: "Congresos", slug: "congresos" } });
    const tema = await prisma.tag.create({ data: { nombre: "Presupuesto 2027", slug: "presupuesto-2027", tipo: "TEMA" } });
    const nota = (titular: string, cobertura: "NACIONAL" | "TABASCO", tags: string[] = []) =>
      prisma.article.create({
        data: {
          titular,
          slug: titular.toLowerCase().replace(/\s+/g, "-"),
          autorId: u.id,
          seccionId: sec.id,
          cobertura,
          estado: "PUBLICADA",
          publicadaEn: new Date(reloj - 3600_000),
          tags: { connect: tags.map((id) => ({ id })) },
        },
      });
    await nota("Pasa en Tabasco", "TABASCO");
    await nota("Pasa en el pais", "NACIONAL", [tema.id]);
    for (const [email, coberturas, temas] of [
      ["tab@x.mx", ["TABASCO"], []],
      ["nac@x.mx", ["NACIONAL"], []],
      ["tema@x.mx", ["TABASCO"], ["presupuesto-2027"]],
    ] as const) {
      await prisma.subscriber.create({ data: { email, coberturas: [...coberturas], temas: [...temas], confirmado: true, tokenBaja: email } });
    }
    await prisma.subscriber.create({ data: { email: "pendiente@x.mx", coberturas: ["TABASCO"], confirmado: false, tokenBaja: "p" } });

    expect(await enviarSintesis(ctx())).toEqual({ enviados: 3 });
    const por = Object.fromEntries(enviados.map((c) => [c.para, c.texto]));
    expect(por["tab@x.mx"]).toContain("Pasa en Tabasco");
    expect(por["tab@x.mx"]).not.toContain("Pasa en el pais");
    expect(por["nac@x.mx"]).toContain("Pasa en el pais");
    expect(por["tema@x.mx"]).toContain("TEMA QUE SIGUES: PRESUPUESTO 2027");
    expect(enviados[0]!.cabeceras?.["List-Unsubscribe"]).toMatch(/^<https:\/\/media\.vertexapp\.org\/api\/boletin\/baja\?token=/);

    expect(await enviarSintesis(ctx())).toEqual({ enviados: 0, omitido: "ya se envió hoy" });
    reloj += 86_400_000; // miércoles: sin notas nuevas
    expect(await enviarSintesis(ctx())).toEqual({ enviados: 0, omitido: "no hay notas nuevas" });
    reloj = Date.UTC(2026, 11, 5, 13, 0, 0); // sábado
    expect(await enviarSintesis(ctx())).toEqual({ enviados: 0, omitido: "fin de semana" });
  });
});
