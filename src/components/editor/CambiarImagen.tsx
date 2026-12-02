"use client";

import { useState } from "react";
import { Aviso, Boton, estilos } from "@/components/admin/ui";
import { buscarCommons, buscarFotos, crearTarjeta, importarCommons } from "@/app/admin/(panel)/fototeca/acciones";
import type { FotoFototeca } from "@/server/media/fototeca";
import type { ImagenCommons } from "@/server/media/commons";
import type { MediaInfo } from "./tipos";
import s from "./editor.module.css";

/**
 * "Cambiar imagen" (SPEC 12.6), en el orden recomendado: 1) fototeca propia (con las 6 más relevantes para la
 * nota), 2) foto oficial o de agencia subida con su licencia, 3) Wikimedia Commons, 4) tarjeta tipográfica.
 */

export const MAX_USOS_MES = 3;

export function aMediaInfo(f: FotoFototeca): MediaInfo {
  return { id: f.id, alt: f.alt, credito: f.credito, origen: f.origen, ancho: f.ancho, alto: f.alto, url: f.url, pieDeFoto: f.pieDeFoto, usosMes: f.usosMes };
}

type Pestana = "fototeca" | "commons" | "tarjeta";

function Miniatura({ f, elegida, alElegir }: { f: FotoFototeca; elegida: boolean; alElegir: () => void }) {
  return (
    <li>
      <button type="button" aria-pressed={elegida} aria-label={`Usar foto: ${f.alt || "sin texto alternativo"}`} onClick={alElegir}>
        {/* eslint-disable-next-line @next/next/no-img-element -- variante propia */}
        {f.url ? <img src={f.url} alt="" /> : <span>{f.alt}</span>}
      </button>
      <small className={f.usosMes >= MAX_USOS_MES ? s.usosAlto : undefined}>
        {f.ancho < 1200 ? `${f.ancho} px · ` : ""}
        {f.usos ? `Usada en ${f.usos} ${f.usos === 1 ? "nota" : "notas"}` : "Sin usar"}
      </small>
    </li>
  );
}

export function CambiarImagen({
  csrf,
  tagIds,
  titular,
  cobertura,
  elegidaId,
  alElegir,
}: {
  csrf: string;
  tagIds: string[];
  titular: string;
  cobertura: "NACIONAL" | "TABASCO" | null;
  elegidaId: string | null;
  alElegir: (m: MediaInfo) => void;
}) {
  const [pestana, setPestana] = useState<Pestana | null>(null);
  const [q, setQ] = useState("");
  const [fotos, setFotos] = useState<{ sugeridas: FotoFototeca[]; fotos: FotoFototeca[] } | null>(null);
  const [commons, setCommons] = useState<ImagenCommons[] | null>(null);
  const [qCommons, setQCommons] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function correr<T>(f: () => Promise<{ ok: true; datos: T } | { ok: false; mensaje: string }>, alTerminar: (d: T) => void) {
    setOcupado(true);
    setError(null);
    const r = await f();
    setOcupado(false);
    if (r.ok) alTerminar(r.datos);
    else setError(r.mensaje);
  }

  function abrir(p: Pestana) {
    setPestana(p);
    setError(null);
    if (p === "fototeca" && !fotos) void correr(() => buscarFotos({ csrf, tagIds }), setFotos);
  }

  const PESTANAS: Array<[Pestana, string]> = [
    ["fototeca", "Fototeca"],
    ["commons", "Wikimedia Commons"],
    ["tarjeta", "Tarjeta tipográfica"],
  ];

  return (
    <div className={s.cambiarImagen}>
      <p className={s.dato}>
        Mejor una foto propia de la fototeca. Si es oficial o de agencia, súbela arriba y marca su origen, licencia y
        dirección.
      </p>
      <div role="group" aria-label="Cambiar imagen" className={s.pestanas}>
        {PESTANAS.map(([p, t]) => (
          <button key={p} type="button" aria-pressed={pestana === p} onClick={() => abrir(p)}>
            {t}
          </button>
        ))}
      </div>
      {error ? <Aviso tipo="error">{error}</Aviso> : null}

      {pestana === "fototeca" ? (
        <div>
          <form
            className={s.buscarFotos}
            onSubmit={(e) => {
              e.preventDefault();
              void correr(() => buscarFotos({ csrf, q, tagIds }), setFotos);
            }}
          >
            <label htmlFor="buscar-fototeca" className="sr-only">
              Buscar en la fototeca
            </label>
            <input id="buscar-fototeca" className={estilos.entrada} value={q} maxLength={100} placeholder="Persona, lugar, evento…" onChange={(e) => setQ(e.target.value)} />
            <Boton type="submit" variante="secundario" disabled={ocupado}>
              Buscar
            </Boton>
          </form>
          {ocupado && !fotos ? <p className={s.dato}>Buscando…</p> : null}
          {fotos?.sugeridas.length ? (
            <>
              <h3 className={s.subtituloPanel}>Sugeridas por las etiquetas de la nota</h3>
              <ul className={s.galeria}>
                {fotos.sugeridas.map((f) => (
                  <Miniatura key={f.id} f={f} elegida={elegidaId === f.id} alElegir={() => alElegir(aMediaInfo(f))} />
                ))}
              </ul>
            </>
          ) : null}
          {fotos ? (
            <>
              <h3 className={s.subtituloPanel}>{q ? "Resultados" : "Recientes"}</h3>
              {fotos.fotos.length ? (
                <ul className={s.galeria}>
                  {fotos.fotos.map((f) => (
                    <Miniatura key={f.id} f={f} elegida={elegidaId === f.id} alElegir={() => alElegir(aMediaInfo(f))} />
                  ))}
                </ul>
              ) : (
                <p className={s.dato}>No hay fotos con esa búsqueda.</p>
              )}
            </>
          ) : null}
        </div>
      ) : null}

      {pestana === "commons" ? (
        <div>
          <form
            className={s.buscarFotos}
            onSubmit={(e) => {
              e.preventDefault();
              void correr(() => buscarCommons({ csrf, q: qCommons }), setCommons);
            }}
          >
            <label htmlFor="buscar-commons" className="sr-only">
              Buscar en Wikimedia Commons
            </label>
            <input
              id="buscar-commons"
              className={estilos.entrada}
              value={qCommons}
              maxLength={100}
              placeholder="Nombre de la persona o del lugar"
              onChange={(e) => setQCommons(e.target.value)}
            />
            <Boton type="submit" variante="secundario" disabled={ocupado}>
              Buscar
            </Boton>
          </form>
          <p className={s.dato}>Solo se muestran fotos con licencia libre. El autor, la licencia y el enlace se copian al crédito.</p>
          {ocupado ? <p className={s.dato}>Un momento…</p> : null}
          {commons && !commons.length ? <p className={s.dato}>No encontramos fotos con licencia libre.</p> : null}
          {commons?.length ? (
            <ul className={s.listaCommons}>
              {commons.map((c) => (
                <li key={c.pageid}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Commons solo en el panel */}
                  <img src={c.miniatura} alt="" loading="lazy" />
                  <div>
                    <strong>{c.titulo}</strong>
                    <small>
                      {c.autor} · {c.licencia} · {c.ancho} × {c.alto} px
                    </small>
                    <Boton
                      type="button"
                      variante="secundario"
                      disabled={ocupado}
                      onClick={() => void correr(() => importarCommons({ csrf, pageid: c.pageid }), (f) => alElegir(aMediaInfo(f)))}
                    >
                      Importar y usar
                    </Boton>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {pestana === "tarjeta" ? (
        <div>
          <p className={s.dato}>
            Fondo de la paleta con el titular, la cobertura y el nombre del medio. Sirve para redes, pero rinde menos en Google
            Discover que una foto.
          </p>
          <Boton
            type="button"
            variante="secundario"
            disabled={ocupado || titular.trim().length < 5}
            onClick={() => void correr(() => crearTarjeta({ csrf, titular, cobertura }), (f) => alElegir(aMediaInfo(f)))}
          >
            {ocupado ? "Creando…" : "Crear tarjeta con el titular"}
          </Boton>
        </div>
      ) : null}
    </div>
  );
}
