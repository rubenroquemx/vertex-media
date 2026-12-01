import Link from "next/link";
import { z } from "zod";
import { formatearFechaHora } from "@/lib/fechas";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import s from "../notas/notas.module.css";

export const metadata = { title: "Auditoría" };

const POR_PAGINA = 50;

/** Bitácora de solo lectura (13.1). La app no puede modificarla ni borrarla (permisos de la base). */
export default async function Auditoria({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { usuario } = await requerirSesion();
  exigirPagina(usuario.rol, "auditoria.ver");
  const q = z
    .object({
      accion: z.string().max(60).regex(/^[a-z0-9_.]*$/).optional().catch(undefined),
      pagina: z.coerce.number().int().min(1).max(10_000).catch(1),
    })
    .parse(await searchParams);

  const donde = q.accion ? { accion: { startsWith: q.accion } } : {};
  const [registros, total] = await Promise.all([
    prisma.auditLog.findMany({
      where: donde,
      orderBy: { createdAt: "desc" },
      skip: (q.pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      include: { user: { select: { nombre: true } } },
    }),
    prisma.auditLog.count({ where: donde }),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));

  return (
    <>
      <h1 className={s.titulo}>Auditoría</h1>
      <form className={s.filtros} method="get">
        <label>
          Acción
          <select name="accion" defaultValue={q.accion ?? ""} className={s.selector}>
            <option value="">Todas</option>
            <option value="sesion.">Sesiones</option>
            <option value="2fa.">Doble factor</option>
            <option value="password.">Contraseñas</option>
            <option value="usuario.">Usuarios</option>
            <option value="nota.">Notas</option>
            <option value="seccion.">Secciones</option>
            <option value="media.">Imágenes</option>
          </select>
        </label>
        <button type="submit" className={s.selector}>
          Filtrar
        </button>
      </form>
      <table className={s.tabla}>
        <caption className="sr-only">Registros de auditoría</caption>
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Quién</th>
            <th scope="col">Acción</th>
            <th scope="col">Sobre</th>
            <th scope="col">Canal</th>
          </tr>
        </thead>
        <tbody>
          {registros.map((r) => (
            <tr key={r.id}>
              <td>{formatearFechaHora(r.createdAt)}</td>
              <td>{r.user?.nombre ?? "Sistema"}</td>
              <td>{r.accion}</td>
              <td>
                {r.entidad === "Article" && r.entidadId ? (
                  <Link href={`/admin/notas/${r.entidadId}`}>Nota</Link>
                ) : (
                  (r.entidad ?? "—")
                )}
                {r.detalles ? <div>{JSON.stringify(r.detalles).slice(0, 160)}</div> : null}
              </td>
              <td>{r.canal === "PANEL" ? "Panel" : r.canal === "MCP" ? "Vía Claude" : "Sistema"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {paginas > 1 ? (
        <nav className={s.paginacion} aria-label="Páginas">
          {q.pagina > 1 ? <Link href={`?accion=${q.accion ?? ""}&pagina=${q.pagina - 1}`}>← Anterior</Link> : null}
          <span>
            Página {q.pagina} de {paginas}
          </span>
          {q.pagina < paginas ? <Link href={`?accion=${q.accion ?? ""}&pagina=${q.pagina + 1}`}>Siguiente →</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
