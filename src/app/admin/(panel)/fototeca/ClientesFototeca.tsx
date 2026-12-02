"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Aviso } from "@/components/admin/ui";
import { ZonaSubida } from "@/components/editor/SubirImagen";
import { SelectorEtiquetas, type EtiquetaOpcion } from "@/components/editor/SelectorEtiquetas";
import { guardarEtiquetas, guardarPuntoFocal } from "./acciones";
import s from "./fototeca.module.css";

/** Carga masiva (12.6): varias fotos a la vez; al terminar, la lista se actualiza. */
export function SubidaMasiva({ csrf }: { csrf: string }) {
  const router = useRouter();
  const [subidas, setSubidas] = useState(0);
  return (
    <div>
      <ZonaSubida
        csrf={csrf}
        multiple
        texto="Arrastra aquí las fotos del evento o haz clic para elegirlas"
        alSubir={() => {
          setSubidas((n) => n + 1);
          router.refresh();
        }}
      />
      {subidas ? (
        <p role="status" className={s.estado}>
          {subidas} {subidas === 1 ? "foto subida" : "fotos subidas"}. Completa su texto alternativo, crédito y etiquetas.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Punto focal (12.6): el editor toca la zona importante y se generan los recortes sin cortarla.
 * También con teclado: flechas para moverlo y Enter para guardarlo.
 */
export function PuntoFocal({
  csrf,
  id,
  url,
  alt,
  inicial,
  puedeEditar,
}: {
  csrf: string;
  id: string;
  url: string;
  alt: string;
  inicial: { x: number; y: number };
  puedeEditar: boolean;
}) {
  const router = useRouter();
  const [p, setP] = useState(inicial);
  const [estado, setEstado] = useState<"" | "guardando" | "listo" | string>("");

  async function guardar(nuevo: { x: number; y: number }) {
    setP(nuevo);
    setEstado("guardando");
    const r = await guardarPuntoFocal({ csrf, id, ...nuevo });
    setEstado(r.ok ? "listo" : r.mensaje);
    if (r.ok) router.refresh();
  }

  const mover = (dx: number, dy: number) => setP((v) => ({ x: Math.min(1, Math.max(0, v.x + dx)), y: Math.min(1, Math.max(0, v.y + dy)) }));

  return (
    <div className={s.focal}>
      <div
        className={s.lienzo}
        role={puedeEditar ? "application" : undefined}
        aria-label={puedeEditar ? "Punto focal: usa las flechas para moverlo y Enter para guardar" : undefined}
        tabIndex={puedeEditar ? 0 : -1}
        onKeyDown={(e) => {
          if (!puedeEditar) return;
          const paso = e.shiftKey ? 0.1 : 0.03;
          if (e.key === "ArrowLeft") mover(-paso, 0);
          else if (e.key === "ArrowRight") mover(paso, 0);
          else if (e.key === "ArrowUp") mover(0, -paso);
          else if (e.key === "ArrowDown") mover(0, paso);
          else if (e.key === "Enter") void guardar(p);
          else return;
          e.preventDefault();
        }}
        onClick={(e) => {
          if (!puedeEditar) return;
          const r = e.currentTarget.getBoundingClientRect();
          void guardar({ x: Math.round(((e.clientX - r.left) / r.width) * 1000) / 1000, y: Math.round(((e.clientY - r.top) / r.height) * 1000) / 1000 });
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- variante propia */}
        <img src={url} alt={alt} />
        <svg className={s.marca} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <circle cx={p.x * 100} cy={p.y * 100} r="2.2" />
        </svg>
      </div>
      <p aria-live="polite" className={s.estado}>
        {estado === "guardando"
          ? "Generando recortes…"
          : estado === "listo"
            ? "Punto focal guardado. Los recortes ya se actualizaron."
            : estado
              ? estado
              : puedeEditar
                ? "Toca la parte más importante de la foto (una cara, el orador). Los recortes la conservan."
                : ""}
      </p>
    </div>
  );
}

/** Etiquetas de la foto: persona, institución, municipio o tema. Se guardan al cambiar. */
export function EtiquetasFoto({
  csrf,
  id,
  etiquetas,
  seleccionadas,
  deshabilitado,
}: {
  csrf: string;
  id: string;
  etiquetas: EtiquetaOpcion[];
  seleccionadas: string[];
  deshabilitado: boolean;
}) {
  const [ids, setIds] = useState(seleccionadas);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  return (
    <div>
      <SelectorEtiquetas
        etiquetas={etiquetas}
        seleccionadas={ids}
        puedeCrear={false}
        crear={async () => ({ error: "Crea la etiqueta desde el editor de una nota o en Etiquetas." })}
        deshabilitado={deshabilitado}
        alCambiar={async (nuevas) => {
          setIds(nuevas);
          const r = await guardarEtiquetas({ csrf, id, tagIds: nuevas });
          setMensaje(r.ok ? { ok: true, texto: "Etiquetas guardadas." } : { ok: false, texto: r.mensaje });
        }}
      />
      {mensaje ? <Aviso tipo={mensaje.ok ? "ok" : "error"}>{mensaje.texto}</Aviso> : null}
    </div>
  );
}
