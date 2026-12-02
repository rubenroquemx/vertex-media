import { Aviso, Boton, CampoCsrf, estilos } from "@/components/admin/ui";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { borrarTermino, guardarTermino } from "./acciones";
import n from "../notas/notas.module.css";
import p from "../portada/portada.module.css";

export const metadata = { title: "Glosario" };

/** Glosario (SPEC 10): en las notas se subraya la primera aparición de cada término y se explica al tocarlo. */
export default async function Glosario({ searchParams }: { searchParams: Promise<{ guardado?: string; error?: string }> }) {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "glosario.administrar");
  const q = await searchParams;
  const terminos = await prisma.glossaryTerm.findMany({ where: { deletedAt: null }, orderBy: { termino: "asc" } });
  const formulario = (t?: (typeof terminos)[number]) => (
    <form action={guardarTermino} className={p.grupo}>
      <CampoCsrf token={csrf} />
      {t ? <input type="hidden" name="id" value={t.id} /> : null}
      <label htmlFor={`termino-${t?.id ?? "nuevo"}`}>Término</label>
      <input id={`termino-${t?.id ?? "nuevo"}`} name="termino" defaultValue={t?.termino} required maxLength={60} className={estilos.entrada} />
      <label htmlFor={`definicion-${t?.id ?? "nuevo"}`}>Definición breve</label>
      <textarea id={`definicion-${t?.id ?? "nuevo"}`} name="definicion" defaultValue={t?.definicion} required maxLength={400} rows={2} className={estilos.entrada} />
      <label htmlFor={`enlace-${t?.id ?? "nuevo"}`}>Enlace para saber más (opcional)</label>
      <input id={`enlace-${t?.id ?? "nuevo"}`} name="enlace" defaultValue={t?.enlace ?? ""} maxLength={500} className={estilos.entrada} placeholder="/tema/… o https://…" />
      <div className={estilos.fila}>
        <Boton type="submit" variante={t ? "secundario" : "principal"}>
          {t ? "Guardar" : "Agregar término"}
        </Boton>
      </div>
    </form>
  );
  return (
    <>
      <h1 className={n.titulo}>Glosario</h1>
      <p>En cada nota se subraya la primera vez que aparece un término y al tocarlo se ve su definición.</p>
      {q.guardado ? <Aviso tipo="ok">Glosario guardado.</Aviso> : null}
      {q.error ? <Aviso tipo="error">{q.error}</Aviso> : null}
      <div className={p.form}>
        <h2>Nuevo término</h2>
        {formulario()}
        <h2>Términos ({terminos.length})</h2>
        {terminos.map((t) => (
          <div key={t.id}>
            {formulario(t)}
            <form action={borrarTermino}>
              <CampoCsrf token={csrf} />
              <input type="hidden" name="id" value={t.id} />
              <Boton type="submit" variante="texto">
                Borrar «{t.termino}»
              </Boton>
            </form>
          </div>
        ))}
      </div>
    </>
  );
}
