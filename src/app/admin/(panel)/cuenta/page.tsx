import { Boton, CampoCsrf } from "@/components/admin/ui";
import { formatearFechaHora } from "@/lib/fechas";
import { auth } from "@/server/auth";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { cerrarOtrasSesiones } from "./acciones";
import { FormPassword, FormPerfil } from "./formularios";
import s from "../notas/notas.module.css";

export const metadata = { title: "Mi cuenta" };

export default async function Cuenta() {
  const { usuario, csrf, sesionId } = await requerirSesion();
  const [sesiones, codigosRestantes] = await Promise.all([
    auth.listarSesiones(usuario.id),
    prisma.recoveryCode.count({ where: { userId: usuario.id, usadoEn: null } }),
  ]);

  return (
    <>
      <h1 className={s.titulo}>Mi cuenta</h1>

      <section aria-labelledby="perfil">
        <h2 id="perfil">Perfil</h2>
        <p>Correo: {usuario.email}</p>
        <FormPerfil csrf={csrf} nombre={usuario.nombre} bio={usuario.bio ?? ""} />
      </section>

      <section aria-labelledby="seguridad">
        <h2 id="seguridad">Contraseña</h2>
        <FormPassword csrf={csrf} />
      </section>

      <section aria-labelledby="doble">
        <h2 id="doble">Doble factor</h2>
        {usuario.totpActivadoEn ? (
          <p>
            Activo desde el {formatearFechaHora(usuario.totpActivadoEn)}. Te quedan {codigosRestantes} códigos de recuperación
            sin usar.
          </p>
        ) : (
          <p>No está activado. Tu rol no lo exige; puedes pedirle al administrador que te asigne uno que lo requiera.</p>
        )}
      </section>

      <section aria-labelledby="sesiones">
        <h2 id="sesiones">Sesiones activas</h2>
        <table className={s.tabla}>
          <thead>
            <tr>
              <th scope="col">Dispositivo</th>
              <th scope="col">Inicio</th>
              <th scope="col">Última actividad</th>
            </tr>
          </thead>
          <tbody>
            {sesiones.map((x) => (
              <tr key={x.id}>
                <td>
                  {x.userAgent?.slice(0, 90) ?? "Navegador desconocido"}
                  {x.id === sesionId ? " (esta sesión)" : ""}
                </td>
                <td>{formatearFechaHora(x.createdAt)}</td>
                <td>{formatearFechaHora(x.ultimaVez)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={cerrarOtrasSesiones}>
          <CampoCsrf token={csrf} />
          <Boton type="submit" variante="peligro">
            Cerrar todas mis sesiones
          </Boton>
        </form>
      </section>
    </>
  );
}
