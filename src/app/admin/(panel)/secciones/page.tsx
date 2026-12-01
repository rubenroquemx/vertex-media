import { Boton, CampoCsrf } from "@/components/admin/ui";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { editarSeccion } from "./acciones";
import { FormSeccion } from "./FormSeccion";
import s from "../notas/notas.module.css";

export const metadata = { title: "Secciones" };

export default async function Secciones() {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "secciones.administrar");
  const secciones = await prisma.section.findMany({
    where: { deletedAt: null },
    orderBy: { orden: "asc" },
    include: { _count: { select: { notas: true } } },
  });

  return (
    <>
      <h1 className={s.titulo}>Secciones</h1>
      <p>La lista final del menú sigue pendiente de confirmar (SPEC 16). La dirección (/seccion) no cambia al renombrar.</p>
      <FormSeccion csrf={csrf} />
      <table className={s.tabla}>
        <caption className="sr-only">Secciones</caption>
        <thead>
          <tr>
            <th scope="col">Sección</th>
            <th scope="col">Dirección</th>
            <th scope="col">Notas</th>
          </tr>
        </thead>
        <tbody>
          {secciones.map((x) => (
            <tr key={x.id}>
              <td>
                <form action={editarSeccion} className={s.filtros}>
                  <CampoCsrf token={csrf} />
                  <input type="hidden" name="id" value={x.id} />
                  <label>
                    Nombre
                    <input name="nombre" defaultValue={x.nombre} className={s.selector} maxLength={60} required />
                  </label>
                  <label>
                    Orden
                    <input name="orden" type="number" defaultValue={x.orden} className={s.selector} min={0} max={999} />
                  </label>
                  <label>
                    <input type="checkbox" name="activa" value="true" defaultChecked={x.activa} /> Activa
                  </label>
                  <Boton type="submit" variante="texto">
                    Guardar
                  </Boton>
                </form>
              </td>
              <td>/{x.slug}</td>
              <td>{x._count.notas}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
