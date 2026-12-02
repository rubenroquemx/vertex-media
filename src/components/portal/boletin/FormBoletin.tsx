"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { eventoClic } from "@/components/nota/cliente/evento";
import s from "./boletin.module.css";

/**
 * "La síntesis de las 7:00" (lienzo v2, anotación 11): correo y coberturas; con `tema`, también "Seguir tema"
 * (10.1, en la v1 por el boletín). Funciona sin JavaScript (formulario normal) y con él (sin recargar).
 * Campo trampa y tiempo mínimo contra robots (13.1). Versión corta del aviso de privacidad junto al formulario (14.2).
 */
export function FormBoletin({
  variante = "oscuro",
  tema,
  whatsapp,
  titulo = "La síntesis política de las 7:00",
  descripcion = "Nacional y Tabasco en tu correo. De lunes a viernes.",
}: {
  variante?: "oscuro" | "claro";
  tema?: { slug: string; nombre: string };
  whatsapp?: string | null;
  titulo?: string;
  descripcion?: string;
}) {
  const id = useId();
  const [t] = useState(() => Date.now());
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setEnviando(true);
    const r = await fetch("/api/boletin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: f.get("email"),
        coberturas: f.getAll("coberturas"),
        tema: tema?.slug,
        sitio_web: f.get("sitio_web") ?? "",
        t,
      }),
    }).catch(() => null);
    const d = (await r?.json().catch(() => null)) as { ok: boolean; mensaje: string } | null;
    setEnviando(false);
    setEstado(d ? { ok: d.ok, texto: d.mensaje } : { ok: false, texto: "No se pudo enviar. Revisa tu conexión." });
    if (d?.ok) eventoClic(tema ? "seguir" : "boletin", null);
  }

  return (
    <section className={variante === "oscuro" ? s.oscuro : s.claro} aria-labelledby={`${id}-titulo`}>
      <div className={s.texto}>
        <h2 id={`${id}-titulo`}>{tema ? `Sigue «${tema.nombre}»` : titulo}</h2>
        <p>{tema ? "Te avisamos de lo nuevo de este tema en el boletín de las 7:00, de lunes a viernes." : descripcion}</p>
      </div>
      {estado?.ok ? (
        <p role="status" className={s.listo}>
          {estado.texto}
        </p>
      ) : (
        <form action="/api/boletin" method="post" className={s.form} onSubmit={(e) => void enviar(e)}>
          <input type="hidden" name="t" value={t} />
          {tema ? <input type="hidden" name="tema" value={tema.slug} /> : null}
          {/* Campo trampa: oculto para personas, visible para robots. */}
          <div className={s.trampa} aria-hidden="true">
            <label htmlFor={`${id}-sitio`}>No llenes este campo</label>
            <input id={`${id}-sitio`} name="sitio_web" tabIndex={-1} autoComplete="off" />
          </div>
          <div className={s.fila}>
            <label htmlFor={`${id}-email`} className="sr-only">
              Correo electrónico
            </label>
            <input id={`${id}-email`} type="email" name="email" required maxLength={254} autoComplete="email" placeholder="Correo electrónico" />
            <button type="submit" disabled={enviando}>
              {enviando ? "Enviando…" : tema ? "Seguir" : "Suscribirme"}
            </button>
          </div>
          <fieldset className={s.coberturas}>
            <legend>Quiero recibir</legend>
            <label>
              <input type="checkbox" name="coberturas" value="TABASCO" defaultChecked /> ◆ Tabasco
            </label>
            <label>
              <input type="checkbox" name="coberturas" value="NACIONAL" defaultChecked /> ● Nacional
            </label>
          </fieldset>
          {estado && !estado.ok ? (
            <p role="alert" className={s.error}>
              {estado.texto}
            </p>
          ) : null}
          <p className={s.aviso}>
            Usamos tu correo solo para enviarte el boletín; te pediremos confirmarlo y puedes darte de baja en un clic.{" "}
            <Link href="/aviso-de-privacidad">Aviso de privacidad</Link>.
          </p>
        </form>
      )}
      {whatsapp && !tema ? (
        <a className={s.whatsapp} href={whatsapp} rel="noopener">
          Unirme por WhatsApp
        </a>
      ) : null}
    </section>
  );
}
