"use client";

import { useId, useRef, useState } from "react";
import { Aviso, Campo, Entrada, estilos } from "@/components/admin/ui";
import { guardarDatosImagen } from "@/app/admin/(panel)/notas/acciones";
import type { MediaInfo } from "./tipos";
import s from "./editor.module.css";

const ORIGENES = [
  ["PROPIA", "Propia (del equipo)"],
  ["OFICIAL", "Oficial con licencia"],
  ["COMMONS", "Wikimedia Commons"],
  ["AGENCIA", "Agencia contratada"],
  ["TERCERO", "De otro medio"],
] as const;

const TIPOS = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAXIMO = 10 * 1024 * 1024;

/**
 * Zona para soltar una foto: se sube al soltarla o elegirla, sin más pasos (D37).
 * Acepta arrastrar y soltar, clic o teclado (Enter o Espacio sobre la zona).
 */
export function ZonaSubida({
  csrf,
  alSubir,
  texto = "Arrastra una foto aquí o haz clic para elegirla",
  multiple = false,
}: {
  csrf: string;
  alSubir: (m: MediaInfo) => void;
  texto?: string;
  /** Carga masiva (fototeca, 12.6): varias fotos a la vez, una tras otra. */
  multiple?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState<{ actual: number; total: number } | null>(null);
  const [encima, setEncima] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const idEntrada = useId();
  const idAyuda = useId();

  /** Sube una foto; regresa el mensaje de error o null. */
  async function subirUna(archivo: File): Promise<string | null> {
    if (!TIPOS.includes(archivo.type)) return `${archivo.name}: usa una foto JPG, PNG, WebP o AVIF.`;
    if (archivo.size > MAXIMO) return `${archivo.name}: pesa más de 10 MB.`;
    const datos = new FormData();
    datos.set("archivo", archivo);
    try {
      const r = await fetch("/api/admin/media", { method: "POST", headers: { "x-csrf": csrf }, body: datos });
      const m = (await r.json()) as MediaInfo & { error?: string };
      if (!r.ok) return m.error ?? "No se pudo subir la foto.";
      alSubir(m);
      return null;
    } catch {
      return "No se pudo subir la foto. Revisa tu conexión.";
    }
  }

  async function subir(lista: FileList | File[] | null | undefined) {
    const archivos = Array.from(lista ?? []).slice(0, multiple ? 30 : 1);
    if (!archivos.length || subiendo) return;
    setError(null);
    setSubiendo(true);
    const errores: string[] = [];
    for (const [i, a] of archivos.entries()) {
      setProgreso({ actual: i + 1, total: archivos.length });
      const e = await subirUna(a);
      if (e) errores.push(e);
    }
    setSubiendo(false);
    setProgreso(null);
    if (entrada.current) entrada.current.value = "";
    if (errores.length) setError(errores.join(" "));
  }

  return (
    <div>
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      <label
        htmlFor={idEntrada}
        className={s.zonaSubida}
        data-encima={encima}
        data-subiendo={subiendo}
        onDragOver={(e) => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => {
          e.preventDefault();
          setEncima(false);
          void subir(e.dataTransfer.files);
        }}
      >
        <span className={s.zonaIcono} aria-hidden="true">
          ⤒
        </span>
        <span>{subiendo ? (progreso && progreso.total > 1 ? `Subiendo foto ${progreso.actual} de ${progreso.total}…` : "Subiendo foto…") : texto}</span>
        <small id={idAyuda}>JPG, PNG, WebP o AVIF · hasta 10 MB · mínimo 1200 px de ancho para publicar</small>
        <input
          ref={entrada}
          id={idEntrada}
          className="sr-only"
          type="file"
          accept={TIPOS.join(",")}
          aria-label={multiple ? "Subir fotos" : "Subir foto"}
          aria-describedby={idAyuda}
          multiple={multiple}
          disabled={subiendo}
          onChange={(e) => void subir(e.target.files)}
        />
      </label>
    </div>
  );
}

/** Texto alternativo, crédito y origen de la imagen. Se guardan al salir de cada campo. */
export function DatosImagen({
  csrf,
  imagen,
  alCambiar,
}: {
  csrf: string;
  imagen: MediaInfo;
  alCambiar: (m: MediaInfo) => void;
}) {
  const [extra, setExtra] = useState({ licencia: "", urlOrigen: "" });
  const [estado, setEstado] = useState<"" | "guardando" | "guardado" | string>("");

  async function guardar(m: MediaInfo, e = extra) {
    setEstado("guardando");
    const r = await guardarDatosImagen({
      csrf,
      id: m.id,
      datos: {
        alt: m.alt,
        credito: m.credito,
        origen: m.origen,
        pieDeFoto: m.pieDeFoto ?? "",
        // Sin cambios en licencia o URL, el servidor conserva las que ya tenía.
        licencia: m.origen === "PROPIA" ? "" : e.licencia || undefined,
        urlOrigen: m.origen === "PROPIA" ? "" : e.urlOrigen || undefined,
      },
    });
    setEstado(r.ok ? "guardado" : r.mensaje);
  }

  const campo = (k: "alt" | "credito" | "pieDeFoto") => ({
    value: (imagen[k] as string | null | undefined) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => alCambiar({ ...imagen, [k]: e.target.value }),
    onBlur: () => void guardar(imagen),
  });

  return (
    <div className={s.datosImagen}>
      <Campo etiqueta="Texto alternativo" id="img-alt" ayuda="Describe lo que se ve, para quien no puede ver la imagen.">
        <Entrada id="img-alt" maxLength={300} {...campo("alt")} />
      </Campo>
      <Campo etiqueta="Crédito" id="img-credito" ayuda='Por ejemplo: "Foto: Congreso de Tabasco".'>
        <Entrada id="img-credito" maxLength={200} {...campo("credito")} />
      </Campo>
      <Campo etiqueta="Origen" id="img-origen">
        <select
          id="img-origen"
          className={estilos.entrada}
          value={imagen.origen}
          onChange={(e) => {
            const m = { ...imagen, origen: e.target.value };
            alCambiar(m);
            void guardar(m);
          }}
        >
          {ORIGENES.map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </Campo>
      {imagen.origen !== "PROPIA" ? (
        <>
          <Campo etiqueta="Licencia" id="img-licencia">
            <Entrada
              id="img-licencia"
              maxLength={200}
              value={extra.licencia}
              onChange={(e) => setExtra({ ...extra, licencia: e.target.value })}
              onBlur={() => void guardar(imagen)}
            />
          </Campo>
          <Campo etiqueta="URL de origen" id="img-url">
            <Entrada
              id="img-url"
              type="url"
              placeholder="https://"
              value={extra.urlOrigen}
              onChange={(e) => setExtra({ ...extra, urlOrigen: e.target.value })}
              onBlur={() => void guardar(imagen)}
            />
          </Campo>
        </>
      ) : null}
      {imagen.origen === "TERCERO" ? (
        <Aviso tipo="atencion">
          Imagen de otro medio: puede tener derechos de autor. Reemplázala por una propia u oficial cuando puedas.
        </Aviso>
      ) : null}
      <Campo etiqueta="Pie de foto (opcional)" id="img-pie">
        <Entrada id="img-pie" maxLength={400} {...campo("pieDeFoto")} />
      </Campo>
      <p className={s.dato} aria-live="polite">
        {estado === "guardando" ? "Guardando datos de la foto…" : estado === "guardado" ? "Datos de la foto guardados." : estado}
      </p>
    </div>
  );
}
