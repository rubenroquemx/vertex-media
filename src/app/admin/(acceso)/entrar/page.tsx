import Link from "next/link";
import { redirect } from "next/navigation";
import { Aviso } from "@/components/admin/ui";
import { sesionActual } from "@/server/auth/sesion-actual";
import { FormEntrar } from "../formularios";
import s from "../acceso.module.css";

export default async function Entrar({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (await sesionActual()) redirect("/admin");
  const q = await searchParams;
  return (
    <>
      <h1 className={s.titulo}>Entrar</h1>
      {q.caducado ? <Aviso tipo="atencion">El tiempo para el segundo paso terminó. Vuelve a entrar.</Aviso> : null}
      {q.recuperada ? <Aviso tipo="ok">Tu contraseña cambió. Entra con la nueva.</Aviso> : null}
      <FormEntrar />
      <p className={s.pie}>
        <Link href="/admin/recuperar">Olvidé mi contraseña</Link>
      </p>
    </>
  );
}
