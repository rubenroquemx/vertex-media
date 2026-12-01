import Link from "next/link";
import { redirect } from "next/navigation";
import { COOKIES } from "@/server/auth/politica";
import { leerCookie } from "@/server/auth/sesion-actual";
import { FormVerificar } from "../../formularios";
import s from "../../acceso.module.css";

export default async function Verificar() {
  if (!(await leerCookie(COOKIES.segundoFactor))) redirect("/admin/entrar");
  return (
    <>
      <h1 className={s.titulo}>Verificación en dos pasos</h1>
      <p className={s.texto}>Abre tu aplicación de autenticación y escribe el código que aparece para Vertex.</p>
      <FormVerificar />
      <p className={s.pie}>
        <Link href="/admin/entrar">Volver a empezar</Link>
      </p>
    </>
  );
}
