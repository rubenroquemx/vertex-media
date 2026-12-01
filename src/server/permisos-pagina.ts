import "server-only";
import { notFound } from "next/navigation";
import type { Rol } from "@/generated/prisma/enums";
import { puede, type Accion } from "@/server/permisos";

/**
 * En páginas del panel: sin permiso, la página no existe (404). No basta con ocultar el enlace del
 * menú. Se usa 404 y no 403 porque `forbidden()` de Next.js sigue siendo experimental.
 */
export function exigirPagina(rol: Rol, accion: Accion): void {
  if (!puede(rol, accion)) notFound();
}
