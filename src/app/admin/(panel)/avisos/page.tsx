import { Aviso, Boton, CampoCsrf, estilos } from "@/components/admin/ui";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { cambiarAviso, crearAviso } from "./acciones";
import n from "../notas/notas.module.css";
import p from "../portada/portada.module.css";

export const metadata = { title: "Avisos Vertex" };

const COINCIDENCIA = { ETIQUETA: "Tema o persona", MUNICIPIO: "Municipio", SECCION: "Sección" } as const;

/** Avisos "Datos en Vertex" (10.7): máximo uno por nota, nunca en Opinión ni en historias, con UTM. */
export default async function Avisos({ searchParams }: { searchParams: Promise<{ guardado?: string; error?: string }> }) {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "publicidad.administrar");
  const q = await searchParams;
  const [avisos, etiquetas, secciones] = await Promise.all([
    prisma.vertexCta.findMany({
      where: { deletedAt: null },
      orderBy: [{ prioridad: "desc" }, { createdAt: "desc" }],
      include: { tag: { select: { nombre: true } }, section: { select: { nombre: true } } },
    }),
    prisma.tag.findMany({ where: { deletedAt: null }, orderBy: { nombre: "asc" }, select: { id: true, nombre: true, tipo: true } }),
    prisma.section.findMany({ where: { deletedAt: null }, orderBy: { orden: "asc" }, select: { id: true, nombre: true } }),
  ]);
  const opciones = (lista: Array<{ id: string; nombre: string }>) =>
    lista.map((t) => (
      <option key={t.id} value={t.id}>
        {t.nombre}
      </option>
    ));
  return (
    <>
      <h1 className={n.titulo}>Avisos «Datos en Vertex»</h1>
      <p>
        Una tarjeta pequeña después de los bloques de la nota que lleva a la app de Vertex, marcada «De la casa». Si ninguna regla
        coincide, no se muestra nada. Los enlaces llevan UTM (utm_source=noticias).
      </p>
      {q.guardado ? <Aviso tipo="ok">Aviso guardado.</Aviso> : null}
      {q.error ? <Aviso tipo="error">{q.error}</Aviso> : null}
      {avisos.length ? (
        <table className={n.tabla}>
          <caption className="sr-only">Avisos</caption>
          <thead>
            <tr>
              <th scope="col">Se aplica a</th>
              <th scope="col">Texto</th>
              <th scope="col">Prioridad</th>
              <th scope="col">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {avisos.map((a) => (
              <tr key={a.id}>
                <td>
                  {COINCIDENCIA[a.coincidencia]}: {a.tag?.nombre ?? a.section?.nombre ?? "—"}
                  {a.activo ? "" : " (en pausa)"}
                </td>
                <td>
                  {a.texto} <small>→ {a.url}</small>
                </td>
                <td>{a.prioridad}</td>
                <td>
                  {(["pausar", "activar", "borrar"] as const)
                    .filter((x) => (x === "pausar" ? a.activo : x === "activar" ? !a.activo : true))
                    .map((x) => (
                      <form key={x} action={cambiarAviso}>
                        <CampoCsrf token={csrf} />
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="accion" value={x} />
                        <Boton type="submit" variante="texto">
                          {x === "pausar" ? "Pausar" : x === "activar" ? "Activar" : "Quitar"}
                        </Boton>
                      </form>
                    ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Todavía no hay avisos.</p>
      )}
      <form action={crearAviso} className={p.form}>
        <CampoCsrf token={csrf} />
        <fieldset className={p.grupo}>
          <legend>Nuevo aviso</legend>
          <label htmlFor="coincidencia">Se aplica cuando la nota tiene…</label>
          <select id="coincidencia" name="coincidencia" className={estilos.entrada} defaultValue="ETIQUETA">
            <option value="ETIQUETA">un tema, persona o institución</option>
            <option value="MUNICIPIO">un municipio</option>
            <option value="SECCION">una sección (aviso general)</option>
          </select>
          <label htmlFor="etiqueta">Tema, persona o institución</label>
          <select id="etiqueta" name="etiqueta" className={estilos.entrada} defaultValue="">
            <option value="">—</option>
            {opciones(etiquetas.filter((t) => t.tipo !== "MUNICIPIO"))}
          </select>
          <label htmlFor="municipio">Municipio</label>
          <select id="municipio" name="municipio" className={estilos.entrada} defaultValue="">
            <option value="">—</option>
            {opciones(etiquetas.filter((t) => t.tipo === "MUNICIPIO"))}
          </select>
          <label htmlFor="seccion">Sección</label>
          <select id="seccion" name="seccion" className={estilos.entrada} defaultValue="">
            <option value="">—</option>
            {opciones(secciones)}
          </select>
          <label htmlFor="texto">Texto</label>
          <input
            id="texto"
            name="texto"
            required
            maxLength={160}
            className={estilos.entrada}
            placeholder="Consulta los resultados electorales históricos de Nacajuca en Vertex"
          />
          <label htmlFor="textoBoton">Botón</label>
          <input id="textoBoton" name="textoBoton" required maxLength={40} defaultValue="Ver en Vertex" className={estilos.entrada} />
          <label htmlFor="url">Página de la app (https://vertexapp.org/…)</label>
          <input id="url" name="url" type="url" required maxLength={1000} className={estilos.entrada} />
          <label htmlFor="prioridad">Prioridad (0 a 100; gana la mayor)</label>
          <input id="prioridad" name="prioridad" type="number" min={0} max={100} defaultValue={0} className={estilos.entrada} />
          <div>
            <Boton type="submit">Guardar aviso</Boton>
          </div>
        </fieldset>
      </form>
    </>
  );
}
