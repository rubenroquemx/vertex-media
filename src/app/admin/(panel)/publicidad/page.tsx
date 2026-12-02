import { Aviso, Boton, CampoCsrf } from "@/components/admin/ui";
import { formatearFechaHora } from "@/lib/fechas";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { env } from "@/server/env";
import { exigirPagina } from "@/server/permisos-pagina";
import { estadisticasAnuncios } from "@/server/portal/anuncios";
import { cambiarAnuncio } from "./acciones";
import { FormAnuncio } from "./FormAnuncio";
import n from "../notas/notas.module.css";

export const metadata = { title: "Publicidad" };

const TIPO = { IMAGEN: "Imagen", ADSENSE: "AdSense", VERTEX: "Promoción de Vertex" } as const;
const VERSION = { TODAS: "Escritorio y celular", ESCRITORIO: "Escritorio", MOVIL: "Celular" } as const;

/** Publicidad (10.6). Solo ADMIN. Un espacio vacío no muestra nada en el portal. */
export default async function Publicidad({ searchParams }: { searchParams: Promise<{ guardado?: string; error?: string }> }) {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "publicidad.administrar");
  const q = await searchParams;
  const [espacios, secciones] = await Promise.all([
    prisma.adSlot.findMany({
      where: { deletedAt: null },
      orderBy: { clave: "asc" },
      include: { creatividades: { where: { deletedAt: null }, orderBy: { createdAt: "desc" } } },
    }),
    prisma.section.findMany({ where: { deletedAt: null, activa: true }, orderBy: { orden: "asc" }, select: { slug: true, nombre: true } }),
  ]);
  const stats = await estadisticasAnuncios(espacios.flatMap((e) => e.creatividades.map((c) => c.id)));
  const ahora = new Date();
  return (
    <>
      <h1 className={n.titulo}>Publicidad</h1>
      <p>
        Nunca hay anuncios dentro de La lectura de Vertex, entre los bloques de datos, en las historias ni en las páginas legales. Todo
        anuncio lleva la etiqueta «Publicidad»; la publicidad política, «Publicidad pagada por…».
      </p>
      {!env().ADSENSE_CLIENTE ? (
        <Aviso tipo="atencion">AdSense no está configurado (ADSENSE_CLIENTE). El aviso de cookies aparece solo cuando hay AdSense activo.</Aviso>
      ) : null}
      {q.guardado ? <Aviso tipo="ok">Anuncio guardado.</Aviso> : null}
      {q.error ? <Aviso tipo="error">{q.error}</Aviso> : null}
      {espacios.map((e) => (
        <section key={e.id} aria-labelledby={`esp-${e.clave}`}>
          <h2 id={`esp-${e.clave}`}>
            {e.nombre} <small>({e.clave})</small>
          </h2>
          <p>
            {e.ubicacion} · {e.tamanos}
          </p>
          {e.creatividades.length ? (
            <table className={n.tabla}>
              <caption className="sr-only">Anuncios de {e.nombre}</caption>
              <thead>
                <tr>
                  <th scope="col">Anuncio</th>
                  <th scope="col">Vigencia</th>
                  <th scope="col">Vistas / clics</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {e.creatividades.map((c) => {
                  const vencido = c.fin && c.fin <= ahora;
                  return (
                    <tr key={c.id}>
                      <td>
                        {TIPO[c.tipo]} · {VERSION[c.version]}
                        {c.cobertura ? ` · ${c.cobertura === "TABASCO" ? "Tabasco" : "Nacional"}` : ""}
                        {c.pagadoPor ? ` · Pagado por ${c.pagadoPor}` : ""}
                        {c.monto ? ` · $${c.monto.toString()}` : ""}
                        {c.alt ? <small> · {c.alt}</small> : null}
                      </td>
                      <td>
                        {c.inicio ? formatearFechaHora(c.inicio) : "Desde ya"} → {c.fin ? formatearFechaHora(c.fin) : "sin fin"}
                        {vencido ? " (terminó)" : !c.activo ? " (en pausa)" : ""}
                      </td>
                      <td>{c.tipo === "ADSENSE" ? "En AdSense" : `${stats[c.id]?.ver ?? 0} / ${stats[c.id]?.clic ?? 0}`}</td>
                      <td>
                        {(["pausar", "activar", "borrar"] as const)
                          .filter((a) => (a === "pausar" ? c.activo : a === "activar" ? !c.activo : true))
                          .map((a) => (
                            <form key={a} action={cambiarAnuncio}>
                              <CampoCsrf token={csrf} />
                              <input type="hidden" name="id" value={c.id} />
                              <input type="hidden" name="accion" value={a} />
                              <Boton type="submit" variante="texto">
                                {a === "pausar" ? "Pausar" : a === "activar" ? "Activar" : "Quitar"}
                              </Boton>
                            </form>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p>Vacío: no se muestra nada.</p>
          )}
          <details>
            <summary>Agregar un anuncio en este espacio</summary>
            <FormAnuncio csrf={csrf} slotId={e.id} tamanos={e.tamanos} secciones={secciones} hayAdsense={Boolean(env().ADSENSE_CLIENTE)} />
          </details>
        </section>
      ))}
    </>
  );
}
