import type { EstadoNota, Rol } from "@/generated/prisma/enums";

/**
 * Matriz de permisos (SPEC 9, 13.1). Se revisa en el servidor en cada página, acción y ruta.
 * Por defecto se niega: lo que no está en la lista no está permitido.
 */

export const ACCIONES = [
  "bandeja.ver",
  "ia.generar",
  "nota.crear",
  "nota.editar_propia",
  "nota.editar_ajena",
  "nota.enviar_revision",
  "nota.publicar",
  "nota.programar",
  "nota.retirar",
  "nota.corregir",
  "etiquetas.administrar",
  "portada.administrar",
  "boletin.ver",
  "paginas.administrar",
  "ajustes.administrar",
  "glosario.administrar",
  "publicidad.administrar",
  "secciones.administrar",
  "fuentes.administrar",
  "usuarios.administrar",
  "limites_ia.administrar",
  "auditoria.ver",
  "estado.ver",
] as const;

export type Accion = (typeof ACCIONES)[number];

const TODOS: Rol[] = ["REDACTOR", "EDITOR", "ADMIN"];
const EDITORES: Rol[] = ["EDITOR", "ADMIN"];
const ADMIN: Rol[] = ["ADMIN"];

const MATRIZ: Record<Accion, readonly Rol[]> = {
  "bandeja.ver": TODOS,
  "ia.generar": TODOS,
  "nota.crear": TODOS,
  "nota.editar_propia": TODOS,
  "nota.editar_ajena": EDITORES,
  "nota.enviar_revision": TODOS,
  "nota.publicar": EDITORES,
  "nota.programar": EDITORES,
  "nota.retirar": EDITORES,
  "nota.corregir": EDITORES,
  // Las etiquetas las usa el checklist; EDITOR y ADMIN las mantienen (PLAN-FASE-1).
  "etiquetas.administrar": EDITORES,
  // Qué nota va en cada espacio de la portada (SPEC 10): quien puede publicar.
  "portada.administrar": EDITORES,
  // Suscriptores del boletín: datos personales, solo ADMIN (13).
  "boletin.ver": ADMIN,
  // Páginas legales, ajustes del medio y publicidad (10.6, 14.1): solo ADMIN. Glosario: también EDITOR.
  "paginas.administrar": ADMIN,
  "ajustes.administrar": ADMIN,
  "glosario.administrar": EDITORES,
  "publicidad.administrar": ADMIN,
  "secciones.administrar": ADMIN,
  "fuentes.administrar": ADMIN,
  "usuarios.administrar": ADMIN,
  "limites_ia.administrar": ADMIN,
  "auditoria.ver": ADMIN,
  "estado.ver": ADMIN,
};

export function puede(rol: Rol | null | undefined, accion: Accion): boolean {
  if (!rol) return false;
  return MATRIZ[accion]?.includes(rol) ?? false;
}

export class PermisoDenegado extends Error {
  constructor(mensaje = "No tienes permiso para hacer esto.") {
    super(mensaje);
    this.name = "PermisoDenegado";
  }
}

export function exigir(rol: Rol | null | undefined, accion: Accion): void {
  if (!puede(rol, accion)) throw new PermisoDenegado();
}

/**
 * Revisión del objeto: un REDACTOR solo edita sus propias notas y solo mientras no estén
 * publicadas, programadas ni retiradas (cambiar una nota pública es tarea de un EDITOR; DECISIONES D23).
 */
export function puedeEditarNota(
  usuario: { id: string; rol: Rol },
  nota: { autorId: string; estado: EstadoNota },
): boolean {
  if (puede(usuario.rol, "nota.editar_ajena")) return true;
  if (nota.autorId !== usuario.id || !puede(usuario.rol, "nota.editar_propia")) return false;
  return nota.estado === "BORRADOR" || nota.estado === "EN_REVISION";
}

export function puedeVerNota(usuario: { id: string; rol: Rol }, nota: { autorId: string }): boolean {
  // Todos ven todas las notas del panel (la bandeja y el escritorio son compartidos); editar es otra cosa.
  void nota;
  return puede(usuario.rol, "nota.crear");
}
