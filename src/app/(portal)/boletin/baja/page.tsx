import s from "@/components/portal/boletin/boletin.module.css";

export const metadata = { title: "Darte de baja", robots: { index: false, follow: false } };

/** Baja del boletín: un botón y se borra el correo (13). */
export default async function Baja({ searchParams }: { searchParams: Promise<{ token?: string; listo?: string; error?: string }> }) {
  const q = await searchParams;
  if (q.listo) {
    return (
      <div className={s.pagina}>
        <h1>Te diste de baja</h1>
        <p>Borramos tu correo de nuestra lista. No recibirás más boletines.</p>
      </div>
    );
  }
  if (q.error || typeof q.token !== "string") {
    return (
      <div className={s.pagina}>
        <h1>El enlace no funcionó</h1>
        <p>Es posible que ya te hayas dado de baja. Si sigues recibiendo correos, escríbenos desde la página de contacto.</p>
      </div>
    );
  }
  return (
    <div className={s.pagina}>
      <h1>¿Darte de baja?</h1>
      <p>Dejarás de recibir La síntesis de las 7:00 y borraremos tu correo.</p>
      <form action="/api/boletin/baja" method="post">
        <input type="hidden" name="token" value={q.token.slice(0, 100)} />
        <button type="submit">Darme de baja</button>
      </form>
    </div>
  );
}
