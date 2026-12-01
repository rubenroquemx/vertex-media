import { Aviso } from "@/components/admin/ui";
import { auth } from "@/server/auth";
import { requiereSegundoFactor } from "@/server/auth/politica";
import { FormInvitacion } from "../../formularios";
import s from "../../acceso.module.css";

const ROLES = { ADMIN: "administrador", EDITOR: "editor", REDACTOR: "redactor" } as const;

export default async function Invitacion({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = token.length < 100 ? await auth.leerInvitacion(token) : null;
  if (!inv) {
    return (
      <>
        <h1 className={s.titulo}>Invitación no válida</h1>
        <Aviso tipo="error">La invitación ya se usó o caducó. Pide una nueva al administrador del panel.</Aviso>
      </>
    );
  }
  return (
    <>
      <h1 className={s.titulo}>Hola, {inv.nombre}</h1>
      <p className={s.texto}>
        Entrarás como {ROLES[inv.rol]} con el correo <strong>{inv.email}</strong>. Crea tu contraseña
        {requiereSegundoFactor(inv.rol) ? "; en el siguiente paso activarás el doble factor." : "."}
      </p>
      <FormInvitacion token={token} />
    </>
  );
}
