"use client";

import Link from "next/link";
import { useId, useState } from "react";
import s from "./contacto.module.css";

/** Formulario de contacto (14.1): redacción o publicidad. Campo trampa y tiempo mínimo contra robots (13.1). */
export function FormContacto() {
  const id = useId();
  const [t] = useState(() => Date.now());
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setEnviando(true);
    const r = await fetch("/api/contacto", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...Object.fromEntries(f), t }),
    }).catch(() => null);
    const d = (await r?.json().catch(() => null)) as { ok: boolean; mensaje: string } | null;
    setEnviando(false);
    setEstado(d ? { ok: d.ok, texto: d.mensaje } : { ok: false, texto: "No se pudo enviar. Revisa tu conexión." });
  }

  if (estado?.ok) {
    return (
      <p role="status" className={s.listo}>
        {estado.texto}
      </p>
    );
  }
  return (
    <form className={s.form} onSubmit={(e) => void enviar(e)}>
      <h2>Escríbenos</h2>
      <div className={s.trampa} aria-hidden="true">
        <label htmlFor={`${id}-sitio`}>No llenes este campo</label>
        <input id={`${id}-sitio`} name="sitio_web" tabIndex={-1} autoComplete="off" />
      </div>
      <label htmlFor={`${id}-tipo`}>Asunto</label>
      <select id={`${id}-tipo`} name="tipo" defaultValue="REDACCION">
        <option value="REDACCION">Redacción: un error, información o una verificación</option>
        <option value="PUBLICIDAD">Publicidad</option>
      </select>
      <label htmlFor={`${id}-nombre`}>Nombre</label>
      <input id={`${id}-nombre`} name="nombre" required maxLength={120} autoComplete="name" />
      <label htmlFor={`${id}-email`}>Correo</label>
      <input id={`${id}-email`} type="email" name="email" required maxLength={254} autoComplete="email" />
      <label htmlFor={`${id}-mensaje`}>Mensaje</label>
      <textarea id={`${id}-mensaje`} name="mensaje" required minLength={10} maxLength={3000} rows={6} />
      {estado ? (
        <p role="alert" className={s.error}>
          {estado.texto}
        </p>
      ) : null}
      <p className={s.aviso}>
        Usamos tus datos solo para responderte; no los guardamos en una base de datos. <Link href="/aviso-de-privacidad">Aviso de privacidad</Link>.
      </p>
      <button type="submit" disabled={enviando}>
        {enviando ? "Enviando…" : "Enviar mensaje"}
      </button>
    </form>
  );
}
