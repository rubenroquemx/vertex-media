import Link from "next/link";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { Boton, CampoCsrf } from "@/components/admin/ui";
import { formatearFechaHora } from "@/lib/fechas";
import { quitarAcentos } from "@/lib/slug";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { crearNota } from "./acciones";
import s from "./notas.module.css";

export const metadata = { title: "Notas" };

const ESTADOS = {
  BORRADOR: "Borrador",
  EN_REVISION: "En revisión",
  PROGRAMADA: "Programada",
  PUBLICADA: "Publicada",
  RETIRADA: "Retirada",
} as const;

const POR_PAGINA = 30;

const filtros = z.object({
  estado: z.enum(["BORRADOR", "EN_REVISION", "PROGRAMADA", "PUBLICADA", "RETIRADA"]).optional().catch(undefined),
  cobertura: z.enum(["NACIONAL", "TABASCO"]).optional().catch(undefined),
  seccion: z.uuid().optional().catch(undefined),
  autor: z.union([z.uuid(), z.literal("yo")]).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(1000).catch(1),
});

export default async function ListaNotas({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { usuario, csrf } = await requerirSesion();
  const f = filtros.parse(await searchParams);

  const donde: Prisma.ArticleWhereInput = {
    deletedAt: null,
    estado: f.estado,
    cobertura: f.cobertura,
    seccionId: f.seccion,
    autorId: f.autor === "yo" ? usuario.id : f.autor,
  };
  if (f.q) {
    // Búsqueda en español sin acentos con la columna generada (D22); consulta parametrizada.
    const ids = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "Article"
      WHERE busqueda @@ websearch_to_tsquery('public.es_sin_acentos', ${quitarAcentos(f.q)})
      LIMIT 500`;
    donde.id = { in: ids.map((r) => r.id) };
  }

  const [lista, total, secciones, autores] = await Promise.all([
    prisma.article.findMany({
      where: donde,
      orderBy: { updatedAt: "desc" },
      skip: (f.pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        id: true,
        titular: true,
        estado: true,
        cobertura: true,
        updatedAt: true,
        programadaPara: true,
        autor: { select: { nombre: true } },
        seccion: { select: { nombre: true } },
      },
    }),
    prisma.article.count({ where: donde }),
    prisma.section.findMany({ where: { deletedAt: null }, orderBy: { orden: "asc" }, select: { id: true, nombre: true } }),
    prisma.user.findMany({ where: { deletedAt: null }, orderBy: { nombre: "asc" }, select: { id: true, nombre: true } }),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const enlacePagina = (p: number) => {
    const u = new URLSearchParams(Object.entries({ ...f, pagina: String(p) }).filter(([, v]) => v) as [string, string][]);
    return `/admin/notas?${u}`;
  };

  return (
    <>
      <div className={s.encabezado}>
        <h1 className={s.titulo}>Notas</h1>
        <form action={crearNota}>
          <CampoCsrf token={csrf} />
          <Boton type="submit">Nueva nota</Boton>
        </form>
      </div>

      <form className={s.filtros} method="get" role="search" aria-label="Filtrar notas">
        <label>
          Buscar
          <input name="q" defaultValue={f.q} className={s.selector} type="search" />
        </label>
        <label>
          Estado
          <select name="estado" defaultValue={f.estado ?? ""} className={s.selector}>
            <option value="">Todos</option>
            {Object.entries(ESTADOS).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Cobertura
          <select name="cobertura" defaultValue={f.cobertura ?? ""} className={s.selector}>
            <option value="">Todas</option>
            <option value="NACIONAL">Nacional</option>
            <option value="TABASCO">Tabasco</option>
          </select>
        </label>
        <label>
          Sección
          <select name="seccion" defaultValue={f.seccion ?? ""} className={s.selector}>
            <option value="">Todas</option>
            {secciones.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}
              </option>
            ))}
          </select>
        </label>
        <label>
          Autor
          <select name="autor" defaultValue={f.autor ?? ""} className={s.selector}>
            <option value="">Todos</option>
            <option value="yo">Mis notas</option>
            {autores.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </select>
        </label>
        <Boton type="submit" variante="secundario">
          Filtrar
        </Boton>
      </form>

      {lista.length === 0 ? (
        <p>No hay notas con esos filtros.</p>
      ) : (
        <table className={s.tabla}>
          <caption className="sr-only">Notas ({total})</caption>
          <thead>
            <tr>
              <th scope="col">Titular</th>
              <th scope="col">Estado</th>
              <th scope="col">Sección</th>
              <th scope="col">Autor</th>
              <th scope="col">Última edición</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((n) => (
              <tr key={n.id}>
                <td>
                  <Link href={`/admin/notas/${n.id}`}>{n.titular}</Link>
                </td>
                <td>
                  <span className={s.estado} data-estado={n.estado}>
                    {ESTADOS[n.estado]}
                  </span>
                  {n.programadaPara ? <div>{formatearFechaHora(n.programadaPara)}</div> : null}
                </td>
                <td>{n.seccion?.nombre ?? "—"}</td>
                <td>{n.autor.nombre}</td>
                <td>{formatearFechaHora(n.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {paginas > 1 ? (
        <nav className={s.paginacion} aria-label="Páginas">
          {f.pagina > 1 ? <Link href={enlacePagina(f.pagina - 1)}>← Anterior</Link> : null}
          <span>
            Página {f.pagina} de {paginas}
          </span>
          {f.pagina < paginas ? <Link href={enlacePagina(f.pagina + 1)}>Siguiente →</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
