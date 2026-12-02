import { formatearFechaHora, formatearHora } from "@/lib/fechas";
import type { Tarjeta } from "@/server/portal/tarjetas";
import { EnlaceMedido } from "@/components/nota/cliente/EnlaceMedido";
import type { PuntoInteraccion } from "@/components/nota/cliente/evento";
import { EtiquetaBreve, EtiquetaCobertura, EtiquetaTipo } from "./Etiquetas";
import { Imagen } from "./Imagen";
import s from "./portal.module.css";

/**
 * Tarjeta de nota para portada y listados. `data-cobertura` la deja filtrar con el selector de edición.
 * Variantes: destacada (foto grande y bajada), normal (foto y titular), compacta (sin bajada), lista (sin foto).
 */
export function TarjetaNota({
  n,
  variante = "normal",
  antetitulo,
  medir,
  nivel = 3,
  principal = false,
}: {
  n: Tarjeta;
  variante?: "destacada" | "normal" | "compacta" | "lista";
  antetitulo?: string;
  medir?: { punto: PuntoInteraccion; nota: string | null };
  nivel?: 2 | 3;
  principal?: boolean;
}) {
  const Titulo = nivel === 2 ? "h2" : "h3";
  const enlace = medir ? (
    <EnlaceMedido href={n.ruta} punto={medir.punto} nota={medir.nota} className={s.enlaceTitular}>
      {n.titular}
    </EnlaceMedido>
  ) : (
    <a href={n.ruta} className={s.enlaceTitular}>
      {n.titular}
    </a>
  );
  const fecha = n.actualizadaEn ?? n.publicadaEn;
  return (
    <article className={s.tarjeta} data-variante={variante} data-cobertura={n.cobertura ?? undefined}>
      {n.imagen && variante !== "lista" ? (
        <Imagen
          img={n.imagen}
          tamanos={variante === "destacada" ? "(max-width: 899px) 100vw, 840px" : "(max-width: 767px) 100vw, 400px"}
          principal={principal}
        />
      ) : null}
      {antetitulo ? <span className={s.antetitulo}>{antetitulo}</span> : null}
      <div className={s.etiquetas}>
        <EtiquetaCobertura cobertura={n.cobertura} municipio={n.municipio?.nombre} />
        {variante === "destacada" ? <EtiquetaTipo tipo={n.tipo} /> : n.tipo === "OPINION" ? <EtiquetaTipo tipo="OPINION" /> : null}
        {n.esBreve ? <EtiquetaBreve /> : null}
      </div>
      <Titulo className={variante === "destacada" ? s.titularDestacado : undefined}>{enlace}</Titulo>
      {n.bajada && (variante === "destacada" || variante === "normal") ? <p className={s.bajadaTarjeta}>{n.bajada}</p> : null}
      <p className={s.metaTarjeta}>
        Por {n.autor.nombre}
        {fecha ? (
          <>
            {" · "}
            {n.actualizadaEn ? "Actualizado " : ""}
            <time dateTime={fecha}>
              {variante === "lista" ? formatearHora(new Date(fecha)) : formatearFechaHora(new Date(fecha))}
            </time>
          </>
        ) : null}
        {` · ${n.tiempoLectura} min`}
      </p>
    </article>
  );
}
