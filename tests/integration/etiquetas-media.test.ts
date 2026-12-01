import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { crearOReutilizarEtiqueta } from "@/server/etiquetas";
import { actualizarDatosMedia, esquemaDatosMediaBorrador } from "@/server/media/servicio";
import { hayBase, prismaPruebas, vaciar } from "./ayuda";

describe.skipIf(!hayBase)("etiquetas desde el editor y datos de imagen (integración)", () => {
  const prisma = hayBase ? prismaPruebas() : (undefined as never);
  let auditoria: string[];
  const deps = () => ({
    db: prisma,
    auditar: async (e: { accion: string }) => {
      auditoria.push(e.accion);
    },
  });

  beforeEach(async () => {
    await vaciar(prisma);
    auditoria = [];
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("crea una etiqueta de tema con slug sin acentos", async () => {
    const t = await crearOReutilizarEtiqueta("Elección judicial", "TEMA", null, prisma);
    expect(t.creada).toBe(true);
    const guardada = await prisma.tag.findUniqueOrThrow({ where: { id: t.id } });
    expect(guardada.slug).toBe("eleccion-judicial");
    expect(guardada.tipo).toBe("TEMA");
  });

  it("reutiliza la que ya existe aunque cambien mayúsculas, sin duplicar", async () => {
    const a = await crearOReutilizarEtiqueta("Presupuesto 2027", "TEMA", null, prisma);
    const b = await crearOReutilizarEtiqueta("presupuesto 2027", "TEMA", null, prisma);
    expect(b.creada).toBe(false);
    expect(b.id).toBe(a.id);
    expect(await prisma.tag.count()).toBe(1);
  });

  it("no crea municipios", async () => {
    await expect(crearOReutilizarEtiqueta("Centro", "MUNICIPIO", null, prisma)).rejects.toThrow();
  });

  describe("datos de imagen", () => {
    async function crear() {
      const [autor, otro] = await Promise.all([
        prisma.user.create({ data: { email: "a@vertex.test", nombre: "A", slug: "a", rol: "REDACTOR" } }),
        prisma.user.create({ data: { email: "b@vertex.test", nombre: "B", slug: "b", rol: "REDACTOR" } }),
      ]);
      // Subida al soltar la foto: sin alt ni crédito todavía (D37).
      const vacios = esquemaDatosMediaBorrador.parse({});
      const media = await prisma.media.create({
        data: { archivo: "f1", ...vacios, ancho: 1600, alto: 900, subidaPorId: autor.id, licencia: "CC BY 4.0" },
      });
      return { autor, otro, media };
    }

    it("quien la subió completa alt, crédito y origen; queda en la bitácora", async () => {
      const { autor, media } = await crear();
      expect(media.alt).toBe("");
      const datos = esquemaDatosMediaBorrador.parse({ alt: "Pleno del Congreso", credito: "Foto: Vertex", origen: "OFICIAL" });
      await actualizarDatosMedia({ id: autor.id, esEditor: false }, media.id, datos, deps());
      const m = await prisma.media.findUniqueOrThrow({ where: { id: media.id } });
      expect([m.alt, m.credito, m.origen]).toEqual(["Pleno del Congreso", "Foto: Vertex", "OFICIAL"]);
      // Sin licencia en la solicitud, se conserva la que tenía.
      expect(m.licencia).toBe("CC BY 4.0");
      expect(auditoria).toEqual(["media.editada"]);
    });

    it("otro redactor no puede cambiarla; un editor sí", async () => {
      const { otro, media } = await crear();
      const datos = esquemaDatosMediaBorrador.parse({ alt: "Otra descripción" });
      await expect(actualizarDatosMedia({ id: otro.id, esEditor: false }, media.id, datos, deps())).rejects.toThrow(
        "No puedes cambiar esta imagen.",
      );
      await actualizarDatosMedia({ id: otro.id, esEditor: true }, media.id, datos, deps());
      expect((await prisma.media.findUniqueOrThrow({ where: { id: media.id } })).alt).toBe("Otra descripción");
    });

    it("limpia HTML del texto alternativo", () => {
      expect(esquemaDatosMediaBorrador.parse({ alt: "<b>Pleno</b><script>x</script>" }).alt).toBe("Pleno");
    });
  });
});
