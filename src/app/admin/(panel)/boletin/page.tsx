import { Aviso, Boton, CampoCsrf } from "@/components/admin/ui";
import { formatearFechaHora } from "@/lib/fechas";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { env } from "@/server/env";
import { exigirPagina } from "@/server/permisos-pagina";
import { CLAVE_ULTIMO_ENVIO } from "@/server/boletin/servicio";
import { enviarPrueba } from "./acciones";
import n from "../notas/notas.module.css";

export const metadata = { title: "Boletín" };

/** Boletín (16.2): suscriptores (solo conteos, sin listar correos), último envío y prueba. Solo ADMIN. */
export default async function PantallaBoletin({ searchParams }: { searchParams: Promise<{ prueba?: string }> }) {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "boletin.ver");
  const q = await searchParams;
  const [confirmados, pendientes, tabasco, nacional, conTemas, ultimo] = await Promise.all([
    prisma.subscriber.count({ where: { confirmado: true, deletedAt: null } }),
    prisma.subscriber.count({ where: { confirmado: false, deletedAt: null } }),
    prisma.subscriber.count({ where: { confirmado: true, deletedAt: null, coberturas: { has: "TABASCO" } } }),
    prisma.subscriber.count({ where: { confirmado: true, deletedAt: null, coberturas: { has: "NACIONAL" } } }),
    prisma.subscriber.count({ where: { confirmado: true, deletedAt: null, NOT: { temas: { isEmpty: true } } } }),
    prisma.setting.findUnique({ where: { clave: CLAVE_ULTIMO_ENVIO } }),
  ]);
  const ultimoEnvio = typeof ultimo?.valor === "string" ? new Date(ultimo.valor) : null;
  return (
    <>
      <h1 className={n.titulo}>Boletín</h1>
      <p>
        &quot;La síntesis de las 7:00&quot; sale sola de lunes a viernes con lo publicado desde el envío anterior, desde{" "}
        <code>{env().SMTP_FROM}</code>.
      </p>
      {!env().BOLETIN_ENVIO ? <Aviso tipo="atencion">El envío diario está apagado en este entorno (BOLETIN_ENVIO=false).</Aviso> : null}
      {q.prueba === "ok" ? <Aviso tipo="ok">Te mandamos la prueba a {usuario.email}.</Aviso> : null}
      {q.prueba === "vacio" ? <Aviso tipo="atencion">No hay notas publicadas en las últimas 24 horas: el boletín no saldría.</Aviso> : null}
      {q.prueba === "error" ? <Aviso tipo="error">No se pudo enviar la prueba. Revisa el correo SMTP en Estado del sistema.</Aviso> : null}
      <table className={n.tabla}>
        <caption className="sr-only">Suscriptores</caption>
        <tbody>
          <tr>
            <th scope="row">Confirmados</th>
            <td>{confirmados}</td>
          </tr>
          <tr>
            <th scope="row">· Reciben Tabasco</th>
            <td>{tabasco}</td>
          </tr>
          <tr>
            <th scope="row">· Reciben Nacional</th>
            <td>{nacional}</td>
          </tr>
          <tr>
            <th scope="row">· Siguen algún tema</th>
            <td>{conTemas}</td>
          </tr>
          <tr>
            <th scope="row">Sin confirmar</th>
            <td>{pendientes}</td>
          </tr>
          <tr>
            <th scope="row">Último envío</th>
            <td>{ultimoEnvio ? formatearFechaHora(ultimoEnvio) : "Todavía no"}</td>
          </tr>
        </tbody>
      </table>
      <form action={enviarPrueba}>
        <CampoCsrf token={csrf} />
        <Boton type="submit" variante="secundario">
          Enviarme una prueba
        </Boton>
      </form>
    </>
  );
}
