import { Boton, CampoCsrf } from "@/components/admin/ui";
import { formatearFechaHora } from "@/lib/fechas";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { cambiarActivo, cambiarRol } from "./acciones";
import { FormInvitar } from "./FormInvitar";
import s from "../notas/notas.module.css";

export const metadata = { title: "Usuarios" };

export default async function Usuarios() {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "usuarios.administrar");
  const usuarios = await prisma.user.findMany({
    where: { deletedAt: null },
    orderBy: [{ activo: "desc" }, { nombre: "asc" }],
    select: {
      id: true,
      nombre: true,
      email: true,
      rol: true,
      activo: true,
      passwordHash: true,
      totpActivadoEn: true,
      sesiones: { where: { revocadaEn: null }, orderBy: { ultimaVez: "desc" }, take: 1, select: { ultimaVez: true } },
    },
  });

  return (
    <>
      <h1 className={s.titulo}>Usuarios</h1>
      <p>No hay registro público: cada persona entra por invitación.</p>
      <FormInvitar csrf={csrf} />

      <table className={s.tabla}>
        <caption className="sr-only">Usuarios del panel</caption>
        <thead>
          <tr>
            <th scope="col">Nombre</th>
            <th scope="col">Rol</th>
            <th scope="col">Doble factor</th>
            <th scope="col">Última actividad</th>
            <th scope="col">Estado</th>
          </tr>
        </thead>
        <tbody>
          {usuarios.map((u) => (
            <tr key={u.id}>
              <td>
                {u.nombre}
                <div>{u.email}</div>
              </td>
              <td>
                {u.id === usuario.id ? (
                  "Administrador (tú)"
                ) : (
                  <form action={cambiarRol} className={s.filtros}>
                    <CampoCsrf token={csrf} />
                    <input type="hidden" name="userId" value={u.id} />
                    <label>
                      <span className="sr-only">Rol de {u.nombre}</span>
                      <select name="rol" defaultValue={u.rol} className={s.selector}>
                        <option value="REDACTOR">Redactor</option>
                        <option value="EDITOR">Editor</option>
                        <option value="ADMIN">Administrador</option>
                      </select>
                    </label>
                    <Boton type="submit" variante="texto">
                      Cambiar
                    </Boton>
                  </form>
                )}
              </td>
              <td>{u.totpActivadoEn ? "Activo" : u.passwordHash ? "Sin activar" : "—"}</td>
              <td>
                {!u.passwordHash
                  ? "Invitación pendiente"
                  : u.sesiones[0]
                    ? formatearFechaHora(u.sesiones[0].ultimaVez)
                    : "—"}
              </td>
              <td>
                {u.id === usuario.id ? (
                  "Activo"
                ) : (
                  <form action={cambiarActivo}>
                    <CampoCsrf token={csrf} />
                    <input type="hidden" name="userId" value={u.id} />
                    <input type="hidden" name="activo" value={u.activo ? "false" : "true"} />
                    {u.activo ? "Activo · " : "Desactivado · "}
                    <Boton type="submit" variante="texto">
                      {u.activo ? "Desactivar" : "Reactivar"}
                    </Boton>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
