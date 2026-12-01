import Link from "next/link";
import { formatearFechaHora, inicioDelDia } from "@/lib/fechas";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import s from "./notas/notas.module.css";

export const metadata = { title: "Escritorio" };

export default async function Escritorio() {
  const { usuario } = await requerirSesion();
  const hoy = inicioDelDia(new Date());
  const manana = new Date(hoy.getTime() + 24 * 3600_000);

  const [porEstado, mios, programadasHoy] = await Promise.all([
    prisma.article.groupBy({ by: ["estado"], where: { deletedAt: null }, _count: { _all: true } }),
    prisma.article.findMany({
      where: { autorId: usuario.id, estado: { in: ["BORRADOR", "EN_REVISION"] }, deletedAt: null },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: { id: true, titular: true, updatedAt: true, estado: true },
    }),
    prisma.article.findMany({
      where: { estado: "PROGRAMADA", programadaPara: { gte: hoy, lt: manana }, deletedAt: null },
      orderBy: { programadaPara: "asc" },
      select: { id: true, titular: true, programadaPara: true },
    }),
  ]);
  const cuenta = (e: string) => porEstado.find((x) => x.estado === e)?._count._all ?? 0;
  const tarjetas = [
    ["BORRADOR", "Borradores"],
    ["EN_REVISION", "En revisión"],
    ["PROGRAMADA", "Programadas"],
    ["PUBLICADA", "Publicadas"],
  ] as const;

  return (
    <>
      <h1 className={s.titulo}>Hola, {usuario.nombre}</h1>
      <div className={s.tarjetas}>
        {tarjetas.map(([estado, nombre]) => (
          <Link key={estado} href={`/admin/notas?estado=${estado}`} className={s.tarjeta}>
            <strong>{cuenta(estado)}</strong>
            <span>{nombre}</span>
          </Link>
        ))}
      </div>

      <h2>Mis borradores</h2>
      {mios.length === 0 ? (
        <p>
          No tienes borradores. <Link href="/admin/notas">Ir a las notas</Link>
        </p>
      ) : (
        <ul>
          {mios.map((n) => (
            <li key={n.id}>
              <Link href={`/admin/notas/${n.id}`}>{n.titular}</Link> · {formatearFechaHora(n.updatedAt)}
            </li>
          ))}
        </ul>
      )}

      <h2>Programadas para hoy</h2>
      {programadasHoy.length === 0 ? (
        <p>Nada programado para hoy.</p>
      ) : (
        <ul>
          {programadasHoy.map((n) => (
            <li key={n.id}>
              <Link href={`/admin/notas/${n.id}`}>{n.titular}</Link> · {formatearFechaHora(n.programadaPara!)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
