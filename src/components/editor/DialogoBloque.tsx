"use client";

import { useEffect, useRef, useState } from "react";
import { Aviso, Boton, Campo, Entrada, estilos } from "@/components/admin/ui";
import { enlaceSeguro, urlIncrustacion } from "@/lib/notas/urls";
import type { BloqueInsertable } from "./BarraHerramientas";
import type { MediaInfo } from "./tipos";
import s from "./editor.module.css";

const TITULOS: Record<BloqueInsertable, string> = {
  imagen: "Insertar imagen",
  video: "Insertar video",
  cajaContexto: "Insertar caja de contexto",
  cajaVerificacion: "Insertar caja de verificación",
  documento: "Insertar documento adjunto",
  enlace: "Enlace",
};

/** Formulario para insertar un bloque del editor. Valida las URLs igual que el servidor. */
export function DialogoBloque({
  tipo,
  imagenes,
  alCerrar,
  alConfirmar,
}: {
  tipo: BloqueInsertable | null;
  imagenes: MediaInfo[];
  alCerrar: () => void;
  alConfirmar: (tipo: BloqueInsertable, attrs: Record<string, string>) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (tipo && !d.open) {
      setError(null);
      d.showModal();
    }
    if (!tipo && d.open) d.close();
  }, [tipo]);

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!tipo) return;
    const datos = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (tipo === "video" && !urlIncrustacion(datos.url)) {
      return setError("Pega un enlace de YouTube, X o Facebook que empiece con https://");
    }
    if ((tipo === "cajaContexto" || tipo === "documento" || tipo === "enlace") && datos.url && !enlaceSeguro(datos.url)) {
      return setError("El enlace debe empezar con https:// o ser una ruta del portal (/...).");
    }
    if (tipo === "imagen") {
      const img = imagenes.find((i) => i.id === datos.mediaId);
      if (!img?.url) return setError("Elige una imagen.");
      alConfirmar(tipo, { mediaId: img.id, src: img.url, alt: img.alt, credito: img.credito, pie: datos.pie ?? "" });
      return;
    }
    alConfirmar(tipo, datos);
  }

  return (
    <dialog ref={ref} className={s.dialogo} onClose={alCerrar} aria-labelledby="dialogo-titulo">
      {tipo ? (
        <form onSubmit={enviar}>
          <h2 id="dialogo-titulo" className={s.dialogoTitulo}>
            {TITULOS[tipo]}
          </h2>
          {error ? <Aviso tipo="error">{error}</Aviso> : null}

          {tipo === "enlace" ? (
            <Campo etiqueta="Dirección del enlace" id="b-url" ayuda="Deja vacío para quitar el enlace.">
              <Entrada id="b-url" name="url" placeholder="https://" autoFocus />
            </Campo>
          ) : null}

          {tipo === "imagen" ? (
            imagenes.length === 0 ? (
              <Aviso tipo="atencion">Primero sube una imagen en el panel de la derecha (Imagen principal).</Aviso>
            ) : (
              <>
                <fieldset className={s.galeria}>
                  <legend className={estilos.etiqueta}>Elige una imagen</legend>
                  {imagenes.map((img, i) => (
                    <label key={img.id} className={s.opcionImagen}>
                      <input type="radio" name="mediaId" value={img.id} defaultChecked={i === 0} />
                      {/* eslint-disable-next-line @next/next/no-img-element -- miniatura propia */}
                      {img.url ? <img src={img.url} alt="" /> : null}
                      <span>{img.alt}</span>
                    </label>
                  ))}
                </fieldset>
                <Campo etiqueta="Pie de foto (opcional)" id="b-pie">
                  <Entrada id="b-pie" name="pie" maxLength={300} />
                </Campo>
              </>
            )
          ) : null}

          {tipo === "video" ? (
            <Campo etiqueta="Enlace del video" id="b-url" ayuda="YouTube, X o Facebook.">
              <Entrada id="b-url" name="url" required placeholder="https://www.youtube.com/watch?v=…" autoFocus />
            </Campo>
          ) : null}

          {tipo === "cajaContexto" ? (
            <>
              <Campo etiqueta="Título de la nota relacionada" id="b-titulo">
                <Entrada id="b-titulo" name="titulo" required maxLength={200} autoFocus />
              </Campo>
              <Campo etiqueta="Enlace" id="b-url" ayuda="De preferencia, una nota del propio portal (/seccion/nota).">
                <Entrada id="b-url" name="url" required />
              </Campo>
            </>
          ) : null}

          {tipo === "cajaVerificacion" ? (
            <>
              <Campo etiqueta="Veredicto" id="b-veredicto">
                <select id="b-veredicto" name="veredicto" className={estilos.entrada} required>
                  <option value="VERDADERO">Verdadero</option>
                  <option value="ENGANOSO">Engañoso</option>
                  <option value="FALSO">Falso</option>
                </select>
              </Campo>
              <Campo etiqueta="Declaración verificada" id="b-declaracion">
                <textarea id="b-declaracion" name="declaracion" className={estilos.entrada} required maxLength={500} />
              </Campo>
              <Campo etiqueta="Explicación" id="b-explicacion">
                <textarea id="b-explicacion" name="explicacion" className={estilos.entrada} required maxLength={1500} />
              </Campo>
            </>
          ) : null}

          {tipo === "documento" ? (
            <>
              <Campo etiqueta="Nombre del documento" id="b-titulo">
                <Entrada id="b-titulo" name="titulo" required maxLength={200} autoFocus />
              </Campo>
              <Campo etiqueta="Enlace al documento" id="b-url" ayuda="PDF o página oficial (https://).">
                <Entrada id="b-url" name="url" required />
              </Campo>
            </>
          ) : null}

          <div className={estilos.fila}>
            <Boton type="submit">{tipo === "enlace" ? "Aplicar" : "Insertar"}</Boton>
            <Boton type="button" variante="secundario" onClick={alCerrar}>
              Cancelar
            </Boton>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
