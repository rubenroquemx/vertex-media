import { describe, expect, it } from "vitest";
import { PAGINAS_FIJAS } from "@/lib/paginas-iniciales";
import { esquemaDocumento, marcasPendientes, textoPlano } from "@/lib/notas/documento";
import { SLUGS_RESERVADOS } from "@/lib/slug";
import { ENLACES_PIE } from "@/components/portal/enlaces";

describe("páginas institucionales y legales (14.1)", () => {
  it("los borradores son documentos válidos y sus direcciones están reservadas", () => {
    for (const p of PAGINAS_FIJAS) {
      expect(esquemaDocumento.safeParse(p.cuerpo).success, p.slug).toBe(true);
      expect(SLUGS_RESERVADOS.has(p.slug), p.slug).toBe(true);
    }
  });

  it("lo que falta decidir va marcado: aviso de privacidad, términos, quiénes somos y contacto no se pueden publicar aún", () => {
    const faltan = (slug: string) => marcasPendientes(textoPlano(PAGINAS_FIJAS.find((p) => p.slug === slug)!.cuerpo)).length;
    for (const slug of ["aviso-de-privacidad", "terminos-y-condiciones", "quienes-somos", "contacto", "publicidad"]) expect(faltan(slug), slug).toBeGreaterThan(0);
    for (const slug of ["politica-editorial", "como-verificamos", "como-medimos", "cookies"]) expect(faltan(slug), slug).toBe(0);
  });

  it("el aviso de privacidad cubre lo que pide 14.2", () => {
    const t = textoPlano(PAGINAS_FIJAS.find((p) => p.slug === "aviso-de-privacidad")!.cuerpo);
    for (const tema of ["Responsable", "Datos que recabamos", "Finalidades primarias", "Transferencias", "ARCO", "Cookies", "Cambios"]) {
      expect(t, tema).toContain(tema);
    }
  });

  it("cada enlace del pie apunta a una página que existe en el sistema", () => {
    const fijas = new Set(PAGINAS_FIJAS.map((p) => p.slug));
    for (const e of ENLACES_PIE.flatMap((g) => g.enlaces)) {
      expect(fijas.has(e.href.slice(1)) || ["/correcciones", "/equipo"].includes(e.href), e.href).toBe(true);
    }
  });
});
