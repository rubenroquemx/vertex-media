import Link from "next/link";
import { RedireccionInicio } from "@/components/portal/boletin/RedireccionInicio";
import s from "@/components/portal/boletin/boletin.module.css";

export const metadata = { title: "Confirmar suscripción", robots: { index: false, follow: false } };

/** Paso 2 de la doble confirmación: un botón (POST), no el simple hecho de abrir el enlace. */
export default async function Confirmar({ searchParams }: { searchParams: Promise<{ token?: string; listo?: string; error?: string }> }) {
  const q = await searchParams;
  if (q.listo) {
    return (
      <div className={s.pagina}>
        <h1>¡Gracias por suscribirte!</h1>
        <p>Tu suscripción está confirmada. Recibirás La síntesis de las 7:00 de lunes a viernes en tu correo.</p>
        <RedireccionInicio />
      </div>
    );
  }
  if (q.error || typeof q.token !== "string") {
    return (
      <div className={s.pagina}>
        <h1>El enlace no funcionó</h1>
        <p>
          Puede que haya vencido (dura 48 horas) o que ya lo hayas usado. <Link href="/boletin">Vuelve a suscribirte</Link>.
        </p>
      </div>
    );
  }
  return (
    <div className={s.pagina}>
      <h1>Confirma tu suscripción</h1>
      <p>Un clic más y recibirás La síntesis de las 7:00.</p>
      <form action="/api/boletin/confirmar" method="post">
        <input type="hidden" name="token" value={q.token.slice(0, 100)} />
        <button type="submit">Confirmar suscripción</button>
      </form>
    </div>
  );
}
