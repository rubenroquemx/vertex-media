"use client";

import { useState } from "react";
import { Boton, CampoCsrf, estilos } from "@/components/admin/ui";
import { ZonaSubida } from "@/components/editor/SubirImagen";
import type { MediaInfo } from "@/components/editor/tipos";
import { crearAnuncio } from "./acciones";
import p from "../portada/portada.module.css";

/** Formulario para llenar un espacio de publicidad (10.6). */
export function FormAnuncio({
  csrf,
  slotId,
  tamanos,
  secciones,
  hayAdsense,
}: {
  csrf: string;
  slotId: string;
  tamanos: string;
  secciones: Array<{ slug: string; nombre: string }>;
  hayAdsense: boolean;
}) {
  const [tipo, setTipo] = useState<"IMAGEN" | "ADSENSE" | "VERTEX">("IMAGEN");
  const [imagen, setImagen] = useState<MediaInfo | null>(null);
  const id = slotId.slice(0, 8);
  return (
    <form action={crearAnuncio} className={p.grupo}>
      <CampoCsrf token={csrf} />
      <input type="hidden" name="slotId" value={slotId} />
      <label htmlFor={`tipo-${id}`}>Qué va en este espacio</label>
      <select id={`tipo-${id}`} name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} className={estilos.entrada}>
        <option value="IMAGEN">Imagen con enlace</option>
        <option value="ADSENSE" disabled={!hayAdsense}>
          Google AdSense{hayAdsense ? "" : " (falta ADSENSE_CLIENTE en el servidor)"}
        </option>
        <option value="VERTEX">Promoción de Vertex (de la casa)</option>
      </select>
      {tipo === "ADSENSE" ? (
        <>
          <label htmlFor={`codigo-${id}`}>Código de la unidad de AdSense</label>
          <textarea id={`codigo-${id}`} name="codigo" rows={5} className={estilos.entrada} required />
          <small className={p.ayuda}>Solo unidades manuales. Los anuncios automáticos de AdSense van apagados (10.6).</small>
        </>
      ) : (
        <>
          <span>Imagen ({tamanos})</span>
          {imagen ? <p>Imagen lista: {imagen.ancho} × {imagen.alto} px.</p> : <ZonaSubida csrf={csrf} texto="Arrastra la imagen del anuncio" alSubir={setImagen} />}
          <input type="hidden" name="mediaId" value={imagen?.id ?? ""} />
          <label htmlFor={`alt-${id}`}>Texto alternativo</label>
          <input id={`alt-${id}`} name="alt" maxLength={200} required className={estilos.entrada} />
          <label htmlFor={`url-${id}`}>{tipo === "VERTEX" ? "Página de Vertex (vertexapp.org)" : "Destino (https://…)"}</label>
          <input id={`url-${id}`} name="urlDestino" type="url" required maxLength={1000} className={estilos.entrada} />
        </>
      )}
      <label htmlFor={`version-${id}`}>Pantallas</label>
      <select id={`version-${id}`} name="version" className={estilos.entrada} defaultValue="TODAS">
        <option value="TODAS">Escritorio y celular</option>
        <option value="ESCRITORIO">Solo escritorio</option>
        <option value="MOVIL">Solo celular</option>
      </select>
      <label htmlFor={`cob-${id}`}>Cobertura</label>
      <select id={`cob-${id}`} name="cobertura" className={estilos.entrada} defaultValue="">
        <option value="">Nacional y Tabasco</option>
        <option value="NACIONAL">Solo Nacional</option>
        <option value="TABASCO">Solo Tabasco</option>
      </select>
      <fieldset className={p.grupo}>
        <legend>No mostrar en estas secciones</legend>
        {secciones.map((x) => (
          <label key={x.slug} className={p.casilla}>
            <input type="checkbox" name="seccionesExcluidas" value={x.slug} /> {x.nombre}
          </label>
        ))}
      </fieldset>
      <label htmlFor={`ini-${id}`}>Inicio (opcional, hora de CDMX)</label>
      <input id={`ini-${id}`} name="inicio" type="datetime-local" className={estilos.entrada} />
      <label htmlFor={`fin-${id}`}>Fin (opcional; al llegar, el espacio se vacía solo)</label>
      <input id={`fin-${id}`} name="fin" type="datetime-local" className={estilos.entrada} />
      <label htmlFor={`pago-${id}`}>Pagado por (obligatorio en publicidad política)</label>
      <input id={`pago-${id}`} name="pagadoPor" maxLength={160} className={estilos.entrada} />
      <label htmlFor={`monto-${id}`}>Monto (MXN, opcional)</label>
      <input id={`monto-${id}`} name="monto" type="number" min={0} step="0.01" className={estilos.entrada} />
      <div>
        <Boton type="submit">Guardar anuncio</Boton>
      </div>
    </form>
  );
}
