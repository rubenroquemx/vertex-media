import { Boton, CampoCsrf } from "@/components/admin/ui";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { borrarEtiqueta } from "./acciones";
import { FormEtiqueta } from "./FormEtiqueta";
import s from "../notas/notas.module.css";

export const metadata = { title: "Etiquetas" };

const TIPOS = { TEMA: "Tema", PERSONA: "Persona", INSTITUCION: "Institución", MUNICIPIO: "Municipio" } as const;

export default async function Etiquetas() {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "etiquetas.administrar");
  const etiquetas = await prisma.tag.findMany({
    where: { deletedAt: null },
    orderBy: [{ tipo: "asc" }, { nombre: "asc" }],
    include: { _count: { select: { notas: true } } },
  });

  return (
    <>
      <h1 className={s.titulo}>Etiquetas</h1>
      <FormEtiqueta csrf={csrf} />
      <table className={s.tabla}>
        <caption className="sr-only">Etiquetas</caption>
        <thead>
          <tr>
            <th scope="col">Nombre</th>
            <th scope="col">Tipo</th>
            <th scope="col">Notas</th>
            <th scope="col">
              <span className="sr-only">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {etiquetas.map((t) => (
            <tr key={t.id}>
              <td>{t.nombre}</td>
              <td>{TIPOS[t.tipo]}</td>
              <td>{t._count.notas}</td>
              <td>
                {t.tipo !== "MUNICIPIO" ? (
                  <form action={borrarEtiqueta}>
                    <CampoCsrf token={csrf} />
                    <input type="hidden" name="id" value={t.id} />
                    <Boton type="submit" variante="texto" aria-label={`Borrar la etiqueta ${t.nombre}`}>
                      Borrar
                    </Boton>
                  </form>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
