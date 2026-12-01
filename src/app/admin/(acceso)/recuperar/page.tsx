import Link from "next/link";
import { FormRecuperar } from "../formularios";
import s from "../acceso.module.css";

export default function Recuperar() {
  return (
    <>
      <h1 className={s.titulo}>Recuperar contraseña</h1>
      <p className={s.texto}>Te enviaremos un enlace de un solo uso, válido por 30 minutos.</p>
      <FormRecuperar />
      <p className={s.pie}>
        <Link href="/admin/entrar">Volver a entrar</Link>
      </p>
    </>
  );
}
