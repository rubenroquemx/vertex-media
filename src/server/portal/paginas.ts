import "server-only";
import type { NodoTipTap } from "@/lib/notas/documento";
import { prisma } from "@/server/db";
import { enCache } from "./cache";

/** Páginas institucionales y legales (14.1): solo las publicadas se ven en el portal. */
export const paginaPublica = enCache(async (slug: string) => {
  const p = await prisma.page.findFirst({
    where: { slug, publicada: true, deletedAt: null },
    select: { slug: true, titulo: true, cuerpo: true, updatedAt: true },
  });
  return p ? { slug: p.slug, titulo: p.titulo, cuerpo: p.cuerpo as unknown as NodoTipTap, actualizada: p.updatedAt.toISOString() } : null;
}, "pagina");
