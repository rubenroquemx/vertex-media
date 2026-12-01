import { requerirSesion } from "@/server/auth/sesion-actual";
import s from "./panel.module.css";

export const metadata = { title: "Escritorio" };

export default async function Escritorio() {
  const { usuario } = await requerirSesion();
  return (
    <>
      <h1 className={s.titulo}>Hola, {usuario.nombre}</h1>
      <p>El escritorio con tus notas por estado llega en el siguiente paso.</p>
    </>
  );
}
