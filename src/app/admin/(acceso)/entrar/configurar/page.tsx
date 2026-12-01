import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { COOKIES } from "@/server/auth/politica";
import { leerCookie } from "@/server/auth/sesion-actual";
import { qrTotp } from "@/server/auth/totp";
import { FormActivarDobleFactor } from "../../formularios";
import s from "../../acceso.module.css";

export default async function Configurar() {
  const pendiente = await leerCookie(COOKIES.segundoFactor);
  const propuesta = pendiente ? await auth.proponerSecretoTotp(pendiente) : null;
  if (!propuesta) redirect("/admin/entrar?caducado=1");
  const qr = await qrTotp(propuesta.secreto, propuesta.email);
  const agrupado = propuesta.secreto.match(/.{1,4}/g)?.join(" ") ?? propuesta.secreto;

  return (
    <>
      <h1 className={s.titulo}>Activa el doble factor</h1>
      <p className={s.texto}>
        Tu rol lo exige. Escanea este código con una aplicación de autenticación (Google Authenticator, Microsoft
        Authenticator, 1Password u otra) y escribe el código de 6 dígitos que te muestre.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- QR generado en el servidor como data: URL */}
      <img className={s.qr} src={qr} alt="Código QR para configurar la aplicación de autenticación" width={220} height={220} />
      <p className={s.texto}>Si no puedes escanearlo, escribe esta clave en la aplicación:</p>
      <code className={s.secreto}>{agrupado}</code>
      <FormActivarDobleFactor />
    </>
  );
}
