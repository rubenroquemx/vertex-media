import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { normalizarSeo } from "@/lib/notas/seo";
import { rutaPublica } from "./servicio";

const DIAS = 30;

/**
 * Canibalización (12.1 paso 4): otra nota publicada en los últimos 30 días con la misma palabra clave principal.
 * Compara sin mayúsculas ni acentos. Son pocas notas por mes: se filtra en memoria.
 */
export async function buscarCanibalizacion(
  prisma: PrismaClient,
  notaId: string,
  palabraClave: string,
  ahora = new Date(),
): Promise<{ titular: string; ruta: string | null } | null> {
  const clave = normalizarSeo(palabraClave);
  if (!clave) return null;
  const candidatas = await prisma.article.findMany({
    where: {
      id: { not: notaId },
      estado: "PUBLICADA",
      deletedAt: null,
      palabraClave: { not: null },
      publicadaEn: { gte: new Date(ahora.getTime() - DIAS * 86_400_000) },
    },
    orderBy: { publicadaEn: "desc" },
    select: { titular: true, slug: true, palabraClave: true, seccion: { select: { slug: true } } },
    take: 500,
  });
  const n = candidatas.find((c) => normalizarSeo(c.palabraClave ?? "") === clave);
  return n ? { titular: n.titular, ruta: rutaPublica(n) } : null;
}
