import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Boton, CampoCsrf } from "@/components/admin/ui";
import { formatearFechaHora } from "@/lib/fechas";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { notas } from "@/server/notas";
import { compararInstantaneas, type Instantanea } from "@/server/notas/servicio";
import { puede, puedeEditarNota } from "@/server/permisos";
import { restaurarVersion } from "../../acciones";
import s from "../../notas.module.css";

export const metadata = { title: "Historial de la nota" };

export default async function Historial({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { usuario, csrf } = await requerirSesion();
  const nota = await notas.cargar(id).catch(() => null);
  if (!nota) notFound();
  const revisiones = await notas.revisiones(id);
  const q = await searchParams;

  const numA = Number(q.a) || revisiones[1]?.numero;
  const numB = Number(q.b) || revisiones[0]?.numero;
  const ra = revisiones.find((r) => r.numero === numA);
  const rb = revisiones.find((r) => r.numero === numB);
  const cambios = ra && rb ? compararInstantaneas(ra.snapshot as unknown as Instantanea, rb.snapshot as unknown as Instantanea) : [];
  const puedeRestaurar =
    puedeEditarNota(usuario, nota) && (nota.estado !== "PUBLICADA" || puede(usuario.rol, "nota.corregir"));

  return (
    <>
      <p>
        <Link href={`/admin/notas/${id}`}>← Volver al editor</Link>
      </p>
      <h1 className={s.titulo}>Historial: {nota.titular}</h1>

      {revisiones.length === 0 ? (
        <p>Esta nota aún no tiene versiones guardadas a mano.</p>
      ) : (
        <>
          <form className={s.filtros} method="get">
            <label>
              Comparar versión{" "}
              <select name="a" defaultValue={numA} className={s.selector}>
                {revisiones.map((r) => (
                  <option key={r.numero} value={r.numero}>
                    {r.numero}
                  </option>
                ))}
              </select>
            </label>
            <label>
              con la versión{" "}
              <select name="b" defaultValue={numB} className={s.selector}>
                {revisiones.map((r) => (
                  <option key={r.numero} value={r.numero}>
                    {r.numero}
                  </option>
                ))}
              </select>
            </label>
            <Boton type="submit" variante="secundario">
              Comparar
            </Boton>
          </form>

          {ra && rb ? (
            <section aria-label="Diferencias" className={s.diferencias}>
              <h2>
                Cambios de la versión {ra.numero} a la {rb.numero}
              </h2>
              {cambios.length === 0 ? (
                <p>No hay diferencias de contenido.</p>
              ) : (
                <table className={s.tabla}>
                  <thead>
                    <tr>
                      <th scope="col">Campo</th>
                      <th scope="col">Versión {ra.numero}</th>
                      <th scope="col">Versión {rb.numero}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cambios.map((c) => (
                      <tr key={c.campo}>
                        <th scope="row">{c.campo}</th>
                        <td className={s.antes}>{c.antes || "—"}</td>
                        <td className={s.despues}>{c.despues || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          ) : null}

          <table className={s.tabla}>
            <caption className="sr-only">Versiones de la nota</caption>
            <thead>
              <tr>
                <th scope="col">Versión</th>
                <th scope="col">Fecha</th>
                <th scope="col">Quién</th>
                <th scope="col">Motivo</th>
                <th scope="col">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {revisiones.map((r) => (
                <tr key={r.id}>
                  <td>{r.numero}</td>
                  <td>{formatearFechaHora(r.createdAt)}</td>
                  <td>{r.user?.nombre ?? "Sistema"}</td>
                  <td>
                    {r.motivo}
                    {r.esCorreccionPublica ? <div className={s.correccion}>Corrección: {r.textoCorreccion}</div> : null}
                  </td>
                  <td>
                    {puedeRestaurar ? (
                      <form action={restaurarVersion}>
                        <CampoCsrf token={csrf} />
                        <input type="hidden" name="id" value={id} />
                        <input type="hidden" name="numero" value={r.numero} />
                        <Boton type="submit" variante="texto">
                          Restaurar
                        </Boton>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
