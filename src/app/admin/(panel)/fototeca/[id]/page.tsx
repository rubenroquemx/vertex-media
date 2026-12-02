import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { formatearFechaHora } from "@/lib/fechas";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { puntoFocalValido, RECORTES, type ClaveRecorte } from "@/server/media/recortes";
import { mediaInfo } from "@/server/notas/vistas";
import { urlVariante } from "@/server/media/servicio";
import { DatosImagenFototeca } from "./DatosImagenFototeca";
import { EtiquetasFoto, PuntoFocal } from "../ClientesFototeca";
import n from "../../notas/notas.module.css";
import s from "../fototeca.module.css";

export const metadata = { title: "Foto" };

const NOMBRE_RECORTE: Record<ClaveRecorte, string> = { "16x9": "16:9", "4x3": "4:3", "1x1": "1:1", "9x16": "9:16 (historias)", og: "1200×630 (redes)" };

export default async function Foto({ params }: { params: Promise<{ id: string }> }) {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "nota.crear");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [m, etiquetas] = await Promise.all([
    prisma.media.findFirst({
      where: { id, deletedAt: null },
      include: {
        etiquetasFoto: { where: { deletedAt: null }, select: { id: true } },
        notas: { where: { deletedAt: null }, select: { id: true, titular: true, estado: true }, orderBy: { updatedAt: "desc" } },
        subidaPor: { select: { nombre: true } },
      },
    }),
    prisma.tag.findMany({ where: { deletedAt: null }, orderBy: { nombre: "asc" }, select: { id: true, nombre: true, tipo: true } }),
  ]);
  if (!m) notFound();
  const puedeEditar = usuario.rol !== "REDACTOR" || m.subidaPorId === usuario.id;
  const recortes = (m.recortes ?? {}) as Record<string, { webp?: Array<{ ancho: number; ruta: string }> }>;
  return (
    <>
      <p>
        <Link href="/admin/fototeca">← Fototeca</Link>
      </p>
      <h1 className={n.titulo}>{m.alt || "Foto sin texto alternativo"}</h1>
      <div className={s.detalle}>
        <div>
          <PuntoFocal csrf={csrf} id={m.id} url={urlVariante(m.variantes, 1200) ?? ""} alt={m.alt} inicial={puntoFocalValido(m.puntoFocal)} puedeEditar={puedeEditar} />
          <h2 className={s.subtitulo}>Recortes</h2>
          <ul className={s.recortes}>
            {(Object.keys(RECORTES) as ClaveRecorte[]).map((k) => {
              const url = recortes[k]?.webp?.[0]?.ruta;
              return (
                <li key={k}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- recorte propio */}
                  {url ? <img src={url} alt="" loading="lazy" data-recorte={k} /> : <span>Sin recorte</span>}
                  <small>{NOMBRE_RECORTE[k]}</small>
                </li>
              );
            })}
          </ul>
        </div>
        <div className={s.columnaDatos}>
          <section className={s.panel}>
            <h2 className={s.subtitulo}>Datos de la foto</h2>
            {puedeEditar ? (
              <DatosImagenFototeca csrf={csrf} imagen={mediaInfo(m)} />
            ) : (
              <p>Solo quien la subió o un editor puede cambiar sus datos.</p>
            )}
          </section>
          <section className={s.panel}>
            <h2 className={s.subtitulo}>Etiquetas</h2>
            <p className={s.estado}>Persona, institución, municipio o tema. Con ellas el editor encuentra la foto al escribir una nota.</p>
            <EtiquetasFoto
              csrf={csrf}
              id={m.id}
              etiquetas={etiquetas}
              seleccionadas={m.etiquetasFoto.map((t) => t.id)}
              deshabilitado={!puedeEditar}
            />
          </section>
          <section className={s.panel}>
            <h2 className={s.subtitulo}>De la cámara</h2>
            <dl className={s.camara}>
              <dt>Autor</dt>
              <dd>{m.autor ?? "Sin dato"}</dd>
              <dt>Fecha</dt>
              <dd>{m.fechaCaptura ? formatearFechaHora(m.fechaCaptura) : "Sin dato"}</dd>
              <dt>Descripción</dt>
              <dd>{m.descripcionIptc ?? "Sin dato"}</dd>
              <dt>Subida por</dt>
              <dd>
                {m.subidaPor?.nombre ?? "—"} · {formatearFechaHora(m.createdAt)}
              </dd>
            </dl>
          </section>
          <section className={s.panel}>
            <h2 className={s.subtitulo}>Usada en</h2>
            {m.notas.length ? (
              <ul>
                {m.notas.map((x) => (
                  <li key={x.id}>
                    <Link href={`/admin/notas/${x.id}`}>{x.titular}</Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Ninguna nota todavía.</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
