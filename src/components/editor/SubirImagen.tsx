"use client";

import { useState } from "react";
import { Aviso, Boton, Campo, Entrada, estilos } from "@/components/admin/ui";
import type { MediaInfo } from "./tipos";

const ORIGENES = [
  ["PROPIA", "Propia (del equipo)"],
  ["OFICIAL", "Oficial con licencia"],
  ["COMMONS", "Wikimedia Commons"],
  ["AGENCIA", "Agencia contratada"],
  ["TERCERO", "De otro medio"],
] as const;

/** Sube una imagen con sus datos obligatorios (alt, crédito y origen; SPEC 12.6). */
export function SubirImagen({ csrf, alSubir }: { csrf: string; alSubir: (m: MediaInfo) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [origen, setOrigen] = useState<string>("PROPIA");

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = e.currentTarget;
    setSubiendo(true);
    try {
      const r = await fetch("/api/admin/media", {
        method: "POST",
        headers: { "x-csrf": csrf },
        body: new FormData(form),
      });
      const datos = (await r.json()) as MediaInfo & { error?: string };
      if (!r.ok) return setError(datos.error ?? "No se pudo subir la imagen.");
      form.reset();
      alSubir(datos);
    } catch {
      setError("No se pudo subir la imagen. Revisa tu conexión.");
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <form onSubmit={enviar} aria-label="Subir imagen">
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      <Campo etiqueta="Archivo" id="img-archivo" ayuda="JPG, PNG, WebP o AVIF, hasta 10 MB. Mínimo 1200 px de ancho para publicar.">
        <input id="img-archivo" name="archivo" type="file" accept="image/jpeg,image/png,image/webp,image/avif" required />
      </Campo>
      <Campo etiqueta="Texto alternativo" id="img-alt" ayuda="Describe lo que se ve, para quien no puede ver la imagen.">
        <Entrada id="img-alt" name="alt" required minLength={5} maxLength={300} />
      </Campo>
      <Campo etiqueta="Crédito" id="img-credito" ayuda='Por ejemplo: "Foto: Congreso de Tabasco".'>
        <Entrada id="img-credito" name="credito" required maxLength={200} />
      </Campo>
      <Campo etiqueta="Origen" id="img-origen">
        <select
          id="img-origen"
          name="origen"
          className={estilos.entrada}
          value={origen}
          onChange={(e) => setOrigen(e.target.value)}
        >
          {ORIGENES.map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </Campo>
      {origen !== "PROPIA" ? (
        <>
          <Campo etiqueta="Licencia" id="img-licencia">
            <Entrada id="img-licencia" name="licencia" maxLength={200} />
          </Campo>
          <Campo etiqueta="URL de origen" id="img-url">
            <Entrada id="img-url" name="urlOrigen" type="url" placeholder="https://" />
          </Campo>
        </>
      ) : null}
      {origen === "TERCERO" ? (
        <Aviso tipo="atencion">
          Imagen de otro medio: puede tener derechos de autor. Reemplázala por una propia u oficial cuando puedas.
        </Aviso>
      ) : null}
      <Campo etiqueta="Pie de foto (opcional)" id="img-pie">
        <Entrada id="img-pie" name="pieDeFoto" maxLength={400} />
      </Campo>
      <Boton type="submit" variante="secundario" disabled={subiendo}>
        {subiendo ? "Subiendo…" : "Subir imagen"}
      </Boton>
    </form>
  );
}
