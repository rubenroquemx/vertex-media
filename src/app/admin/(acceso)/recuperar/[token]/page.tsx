import Link from "next/link";
import { Aviso } from "@/components/admin/ui";
import { auth } from "@/server/auth";
import { FormRestablecer } from "../../formularios";
import s from "../../acceso.module.css";

export default async function Restablecer({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valido = token.length < 100 && (await auth.tokenRecuperacionValido(token));
  return (
    <>
      <h1 className={s.titulo}>Nueva contraseña</h1>
      {valido ? (
        <>
          <p className={s.texto}>Al guardarla se cerrarán todas tus sesiones abiertas.</p>
          <FormRestablecer token={token} />
        </>
      ) : (
        <>
          <Aviso tipo="error">El enlace ya se usó o caducó.</Aviso>
          <Link href="/admin/recuperar">Pedir un enlace nuevo</Link>
        </>
      )}
    </>
  );
}
