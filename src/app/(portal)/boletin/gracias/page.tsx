import s from "@/components/portal/boletin/boletin.module.css";

export const metadata = { title: "Revisa tu correo", robots: { index: false, follow: true } };

export default function Gracias() {
  return (
    <div className={s.pagina}>
      <h1>Revisa tu correo</h1>
      <p>Te mandamos un enlace para confirmar tu suscripción. Vale 48 horas. Si no lo ves, busca en la carpeta de correo no deseado.</p>
    </div>
  );
}
