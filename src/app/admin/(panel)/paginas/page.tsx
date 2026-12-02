import Link from "next/link";
import { formatearFechaHora } from "@/lib/fechas";
import { marcasPendientes, textoPlano, type NodoTipTap } from "@/lib/notas/documento";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import n from "../notas/notas.module.css";

export const metadata = { title: "Páginas" };

/** Páginas institucionales y legales (14.1). Solo ADMIN. Revisión legal pendiente (14.2). */
export default async function Paginas() {
  const { usuario } = await requerirSesion();
  exigirPagina(usuario.rol, "paginas.administrar");
  const paginas = await prisma.page.findMany({ where: { deletedAt: null }, orderBy: { titulo: "asc" } });
  return (
    <>
      <h1 className={n.titulo}>Páginas</h1>
      <p>
        Se enlazan en el pie de todas las páginas cuando están publicadas. Un abogado debe revisar el aviso de privacidad y los términos
        antes del lanzamiento.
      </p>
      <table className={n.tabla}>
        <caption className="sr-only">Páginas institucionales y legales</caption>
        <thead>
          <tr>
            <th scope="col">Página</th>
            <th scope="col">Estado</th>
            <th scope="col">Faltan datos</th>
            <th scope="col">Última edición</th>
          </tr>
        </thead>
        <tbody>
          {paginas.map((p) => {
            const faltan = marcasPendientes(p.titulo, textoPlano(p.cuerpo as unknown as NodoTipTap)).length;
            return (
              <tr key={p.id}>
                <td>
                  <Link href={`/admin/paginas/${p.slug}`}>{p.titulo}</Link> <small>/{p.slug}</small>
                </td>
                <td>{p.publicada ? "Publicada" : "Sin publicar"}</td>
                <td>{faltan ? `${faltan} ${faltan === 1 ? "dato" : "datos"}` : "—"}</td>
                <td>{formatearFechaHora(p.updatedAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
