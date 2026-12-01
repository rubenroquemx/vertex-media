import { formatearFechaHora } from "@/lib/fechas";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { redis } from "@/server/redis";
import { revisarSalud, LLAVES_SALUD } from "@/server/salud";
import { iaConfigurada } from "@/server/env";
import { exigirPagina } from "@/server/permisos-pagina";
import s from "../notas/notas.module.css";

export const metadata = { title: "Estado del sistema" };

/** Lee el estado de cada componente (fuera del render: usa la hora actual). */
async function componentes(): Promise<Array<[string, boolean, string]>> {
  const salud = await revisarSalud(prisma, redis);
  const leer = async (k: string) => {
    const v = await redis.get(k).catch(() => null);
    return v ? new Date(Number(v)) : null;
  };
  const [latido, ultimaPub, okWeb] = await Promise.all([
    leer(LLAVES_SALUD.latidoWorker),
    leer(LLAVES_SALUD.ultimaPublicacion),
    leer(LLAVES_SALUD.ultimoEstado("web")),
  ]);
  const ahora = Date.now();
  const workerOk = Boolean(latido && ahora - latido.getTime() < 3 * 60_000);

  return [
    ["Sitio público (/api/salud)", Boolean(okWeb && ahora - okWeb.getTime() < 3 * 60_000), okWeb ? formatearFechaHora(okWeb) : "Sin datos"],
    ["Base de datos", salud.baseDeDatos.ok, `${salud.baseDeDatos.ms} ms`],
    ["Redis", salud.redis.ok, `${salud.redis.ms} ms`],
    ["Worker", workerOk, latido ? formatearFechaHora(latido) : "No ha reportado"],
    ["Notas programadas", Boolean(ultimaPub && ahora - ultimaPub.getTime() < 3 * 60_000), ultimaPub ? formatearFechaHora(ultimaPub) : "Sin datos"],
    ["IA", iaConfigurada(), iaConfigurada() ? "Configurada" : "IA no configurada (respuestas simuladas)"],
  ];
}

/** Página de estado (13.2): semáforo por componente y la última vez que funcionó bien. */
export default async function Estado() {
  const { usuario } = await requerirSesion();
  exigirPagina(usuario.rol, "estado.ver");
  const filas = await componentes();

  return (
    <>
      <h1 className={s.titulo}>Estado del sistema</h1>
      <table className={s.tabla}>
        <caption className="sr-only">Estado por componente</caption>
        <thead>
          <tr>
            <th scope="col">Componente</th>
            <th scope="col">Estado</th>
            <th scope="col">Última vez bien / detalle</th>
          </tr>
        </thead>
        <tbody>
          {filas.map(([nombre, ok, detalle]) => (
            <tr key={nombre}>
              <td>{nombre}</td>
              <td>
                <span className={s.estado} data-estado={ok ? "PUBLICADA" : "RETIRADA"}>
                  {ok ? "● Bien" : "■ Revisar"}
                </span>
              </td>
              <td>{detalle}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Las alertas llegan por correo a los administradores y por Telegram si está configurado.</p>
    </>
  );
}
