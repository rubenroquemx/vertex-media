import { anunciosPara, conUtm, type AvisoVertex, type Espacio } from "@/lib/publicidad";
import type { AnuncioPublico } from "@/server/portal/anuncios";
import { AnuncioAdsense, AnuncioImagen, EnlaceVertex } from "./Clientes";
import s from "./publicidad.module.css";

/**
 * Un espacio de publicidad (10.6). Vacío = no se dibuja nada (ni hueco ni etiqueta). Con contenido: etiqueta
 * "Publicidad" (o "Publicidad pagada por…", o "De la casa" para la promoción de Vertex), fondo distinto y alto
 * reservado para no mover la página.
 */
export function EspacioPublicidad({
  anuncios,
  espacio,
  contexto = {},
  adsense,
}: {
  anuncios: AnuncioPublico[];
  espacio: Espacio;
  contexto?: { cobertura?: "NACIONAL" | "TABASCO" | null; seccion?: string | null };
  adsense?: string;
}) {
  const lista = anunciosPara(anuncios, espacio, contexto).filter((a) => a.tipo !== "ADSENSE" || adsense);
  if (!lista.length) return null;
  return (
    <>
      {lista.map((a) => (
        <aside key={a.id} className={`${s.espacio} ${s[`v${a.version}`] ?? ""}`} data-espacio={espacio} aria-label={a.tipo === "VERTEX" ? "De la casa" : "Publicidad"}>
          <span className={s.etiqueta}>{a.tipo === "VERTEX" ? "De la casa" : a.pagadoPor ? `Publicidad pagada por ${a.pagadoPor}` : "Publicidad"}</span>
          {a.tipo === "ADSENSE" ? (
            <AnuncioAdsense cliente={adsense!} slot={a.adsenseSlot!} />
          ) : (
            <AnuncioImagen
              id={a.id}
              imagen={a.imagen!}
              url={a.tipo === "VERTEX" ? conUtm(a.urlDestino!, { medio: `publicidad-${espacio}`, campana: contexto.seccion ?? null, contenido: a.id }) : a.urlDestino!}
              alt={a.alt}
            />
          )}
        </aside>
      ))}
    </>
  );
}

/** "Datos en Vertex" (10.7): máximo uno por nota, con UTM; nunca en historias ni en Opinión. */
export function AvisoDatosVertex({ aviso, nota, seccion }: { aviso: AvisoVertex; nota: string; seccion: string | null }) {
  const url = conUtm(aviso.url, { medio: "nota-aviso", campana: seccion, contenido: nota });
  return (
    <aside className={s.aviso} aria-label="Datos en Vertex">
      <span className={s.deLaCasa}>De la casa · Datos en Vertex</span>
      <p>{aviso.texto}</p>
      <EnlaceVertex url={url} nota={nota}>
        {aviso.textoBoton} <span aria-hidden="true">↗</span>
      </EnlaceVertex>
    </aside>
  );
}
