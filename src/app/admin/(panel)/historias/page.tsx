import Link from "next/link";
import { Boton, CampoCsrf } from "@/components/admin/ui";
import { formatearFechaHora } from "@/lib/fechas";
import { imagenPublica } from "@/lib/imagenes";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { titularCorto } from "@/server/historias";
import { diaDeHistoria } from "@/server/historias-sync";
import { fijarLoEsencial, moverHistoria, quitarHistoria } from "./acciones";
import n from "../notas/notas.module.css";
import s from "./historias.module.css";

export const metadata = { title: "Historias" };

/** Pantalla "Historias" (SPEC 10.2): las tarjetas vigentes, su orden y "Lo esencial hoy" al inicio. */
export default async function PantallaHistorias() {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "portada.administrar");
  const ahora = new Date();
  const [tarjetas, esencial] = await Promise.all([
    prisma.storyCard.findMany({
      where: { deletedAt: null, caducaEn: { gt: ahora }, tipo: "NOTA" },
      orderBy: [{ orden: "asc" }, { createdAt: "asc" }],
      include: {
        article: {
          select: {
            id: true,
            titular: true,
            tituloCorto: true,
            estado: true,
            imagen: { select: { id: true, variantes: true, recortes: true, ancho: true, alto: true, alt: true, credito: true, pieDeFoto: true } },
          },
        },
      },
    }),
    prisma.storyCard.findFirst({
      where: { tipo: "ESENCIAL", deletedAt: null, caducaEn: { gt: ahora }, story: { fecha: diaDeHistoria(ahora) } },
      select: { id: true },
    }),
  ]);
  const hoy = diaDeHistoria(ahora).toISOString().slice(0, 10);
  return (
    <>
      <h1 className={n.titulo}>Historias del día</h1>
      <p>
        Cada nota publicada con &quot;Incluir en historias&quot; crea su tarjeta, que dura 24 horas. Después queda en el{" "}
        <Link href={`/historias/${hoy}`} target="_blank">
          archivo de hoy ↗
        </Link>
        .
      </p>
      <form action={fijarLoEsencial} className={s.fijar}>
        <CampoCsrf token={csrf} />
        <input type="hidden" name="fijar" value={esencial ? "0" : "1"} />
        <span>{esencial ? "La tarjeta “Lo esencial hoy” está fijada al inicio." : "La tarjeta “Lo esencial hoy” no está fijada."}</span>
        <Boton type="submit" variante="secundario">
          {esencial ? "Quitar Lo esencial hoy" : "Fijar Lo esencial hoy al inicio"}
        </Boton>
      </form>
      {tarjetas.length === 0 ? <p>No hay historias vigentes. Marca &quot;Incluir en historias&quot; al publicar una nota.</p> : null}
      <ol className={s.lista}>
        {tarjetas.map((t, i) => {
          const a = t.article;
          const img = a ? imagenPublica(a.imagen, 400, "9x16") : null;
          return (
            <li key={t.id}>
              {/* eslint-disable-next-line @next/next/no-img-element -- recorte 9:16 propio */}
              {img ? <img src={img.src} alt="" /> : <span className={s.sinFoto}>Sin foto</span>}
              <div className={s.datos}>
                <strong>{a ? titularCorto(a) : "Nota borrada"}</strong>
                <small>Caduca: {formatearFechaHora(t.caducaEn)}</small>
                {a ? <Link href={`/admin/notas/${a.id}`}>Editar la nota</Link> : null}
                {a?.imagen ? <Link href={`/admin/fototeca/${a.imagen.id}`}>Ajustar el recorte 9:16</Link> : null}
              </div>
              <div className={s.acciones}>
                {[
                  ["-1", "↑", "Subir"],
                  ["1", "↓", "Bajar"],
                ].map(([dir, flecha, texto]) => (
                  <form key={dir} action={moverHistoria}>
                    <CampoCsrf token={csrf} />
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="dir" value={dir} />
                    <button type="submit" disabled={(dir === "-1" && i === 0) || (dir === "1" && i === tarjetas.length - 1)} aria-label={`${texto}: ${a?.titular ?? ""}`}>
                      {flecha}
                    </button>
                  </form>
                ))}
                <form action={quitarHistoria}>
                  <CampoCsrf token={csrf} />
                  <input type="hidden" name="id" value={t.id} />
                  <Boton type="submit" variante="texto">
                    Quitar
                  </Boton>
                </form>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
