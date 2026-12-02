import { describe, expect, it } from "vitest";
import type { EstadoNota, Rol } from "@/generated/prisma/enums";
import { ACCIONES, puede, puedeEditarNota, type Accion } from "@/server/permisos";

/**
 * Matriz completa rol × acción (13.1). Si alguien cambia un permiso, esta tabla debe cambiar a
 * propósito; así ningún permiso cambia por accidente.
 */
const ESPERADO: Record<Accion, Record<Rol, boolean>> = {
  "bandeja.ver": { REDACTOR: true, EDITOR: true, ADMIN: true },
  "ia.generar": { REDACTOR: true, EDITOR: true, ADMIN: true },
  "nota.crear": { REDACTOR: true, EDITOR: true, ADMIN: true },
  "nota.editar_propia": { REDACTOR: true, EDITOR: true, ADMIN: true },
  "nota.editar_ajena": { REDACTOR: false, EDITOR: true, ADMIN: true },
  "nota.enviar_revision": { REDACTOR: true, EDITOR: true, ADMIN: true },
  "nota.publicar": { REDACTOR: false, EDITOR: true, ADMIN: true },
  "nota.programar": { REDACTOR: false, EDITOR: true, ADMIN: true },
  "nota.retirar": { REDACTOR: false, EDITOR: true, ADMIN: true },
  "nota.corregir": { REDACTOR: false, EDITOR: true, ADMIN: true },
  "etiquetas.administrar": { REDACTOR: false, EDITOR: true, ADMIN: true },
  "portada.administrar": { REDACTOR: false, EDITOR: true, ADMIN: true },
  "boletin.ver": { REDACTOR: false, EDITOR: false, ADMIN: true },
  "paginas.administrar": { REDACTOR: false, EDITOR: false, ADMIN: true },
  "ajustes.administrar": { REDACTOR: false, EDITOR: false, ADMIN: true },
  "glosario.administrar": { REDACTOR: false, EDITOR: true, ADMIN: true },
  "publicidad.administrar": { REDACTOR: false, EDITOR: false, ADMIN: true },
  "secciones.administrar": { REDACTOR: false, EDITOR: false, ADMIN: true },
  "fuentes.administrar": { REDACTOR: false, EDITOR: false, ADMIN: true },
  "usuarios.administrar": { REDACTOR: false, EDITOR: false, ADMIN: true },
  "limites_ia.administrar": { REDACTOR: false, EDITOR: false, ADMIN: true },
  "auditoria.ver": { REDACTOR: false, EDITOR: false, ADMIN: true },
  "estado.ver": { REDACTOR: false, EDITOR: false, ADMIN: true },
};

const ROLES: Rol[] = ["REDACTOR", "EDITOR", "ADMIN"];

describe("matriz de permisos", () => {
  it("cubre todas las acciones", () => {
    expect(Object.keys(ESPERADO).sort()).toEqual([...ACCIONES].sort());
  });

  for (const accion of ACCIONES) {
    for (const rol of ROLES) {
      it(`${rol} → ${accion}: ${ESPERADO[accion][rol] ? "sí" : "no"}`, () => {
        expect(puede(rol, accion)).toBe(ESPERADO[accion][rol]);
      });
    }
  }

  it("sin rol, todo se niega", () => {
    for (const accion of ACCIONES) expect(puede(null, accion)).toBe(false);
  });

  it("una acción desconocida se niega", () => {
    expect(puede("ADMIN", "borrar.todo" as Accion)).toBe(false);
  });
});

describe("edición por objeto", () => {
  const redactor = { id: "r1", rol: "REDACTOR" as const };
  const editor = { id: "e1", rol: "EDITOR" as const };
  const estados: EstadoNota[] = ["BORRADOR", "EN_REVISION", "PROGRAMADA", "PUBLICADA", "RETIRADA"];

  it("el REDACTOR edita solo sus notas en borrador o revisión", () => {
    for (const estado of estados) {
      const propia = puedeEditarNota(redactor, { autorId: "r1", estado });
      expect(propia).toBe(estado === "BORRADOR" || estado === "EN_REVISION");
      expect(puedeEditarNota(redactor, { autorId: "otro", estado })).toBe(false);
    }
  });

  it("el EDITOR edita cualquier nota", () => {
    for (const estado of estados) expect(puedeEditarNota(editor, { autorId: "otro", estado })).toBe(true);
  });
});
