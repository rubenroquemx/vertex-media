import { Aviso, Boton, CampoCsrf, estilos } from "@/components/admin/ui";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { guardarAjustes } from "./acciones";
import n from "../notas/notas.module.css";
import p from "../portada/portada.module.css";

export const metadata = { title: "Ajustes" };

const NOMBRES: Record<string, string> = {
  nombreMedio: "Nombre del medio",
  correoRedaccion: "Correo de la redacción",
  correoPublicidad: "Correo de publicidad",
  canalWhatsapp: "Canal de WhatsApp",
  verificacionFacebook: "Verificación de Facebook",
  topeBrevesPorcentaje: "Tope de Breves",
  adsTxt: "ads.txt",
};

/** Ajustes del medio (SPEC 4 Setting, 14.1, 14.3, 10.6). Solo ADMIN. */
export default async function Ajustes({ searchParams }: { searchParams: Promise<{ guardado?: string; error?: string }> }) {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "ajustes.administrar");
  const q = await searchParams;
  const filas = await prisma.setting.findMany({ where: { deletedAt: null } });
  const a = Object.fromEntries(filas.map((f) => [f.clave, f.valor])) as Record<string, unknown>;
  const texto = (k: string) => (typeof a[k] === "string" ? (a[k] as string) : "");
  const redes = (a.redes && typeof a.redes === "object" ? a.redes : {}) as Record<string, string>;
  const campo = (id: string, etiqueta: string, valor: string, extra: Record<string, unknown> = {}, ayuda?: string) => (
    <>
      <label htmlFor={id}>{etiqueta}</label>
      <input id={id} name={id} defaultValue={valor} className={estilos.entrada} {...extra} />
      {ayuda ? <small className={p.ayuda}>{ayuda}</small> : null}
    </>
  );
  return (
    <>
      <h1 className={n.titulo}>Ajustes</h1>
      {q.guardado ? <Aviso tipo="ok">Ajustes guardados.</Aviso> : null}
      {q.error ? <Aviso tipo="error">Revisa el campo «{NOMBRES[q.error] ?? q.error}».</Aviso> : null}
      <form action={guardarAjustes} className={p.form}>
        <CampoCsrf token={csrf} />
        <fieldset className={p.grupo}>
          <legend>El medio</legend>
          {campo("nombreMedio", "Nombre público del portal", texto("nombreMedio") || "Vertex", { required: true, maxLength: 60 }, "Pendiente de decidir: «Vertex» o «Vertex Noticias» (D15).")}
          {campo("correoRedaccion", "Correo de la redacción", texto("correoRedaccion"), { type: "email" }, "Recibe el formulario de contacto. No genérico (14.1).")}
          {campo("correoPublicidad", "Correo de publicidad", texto("correoPublicidad"), { type: "email" })}
        </fieldset>
        <fieldset className={p.grupo}>
          <legend>Redes y WhatsApp</legend>
          {campo("canalWhatsapp", "Canal de WhatsApp", texto("canalWhatsapp"), { type: "url", placeholder: "https://whatsapp.com/channel/…" }, "Si lo dejas vacío, no se muestra «Unirme por WhatsApp».")}
          {campo("x", "X", redes.x ?? "", { type: "url", placeholder: "https://x.com/…" })}
          {campo("facebook", "Facebook", redes.facebook ?? "", { type: "url" })}
          {campo("instagram", "Instagram", redes.instagram ?? "", { type: "url" })}
          {campo("tiktok", "TikTok", redes.tiktok ?? "", { type: "url" })}
          {campo("youtube", "YouTube", redes.youtube ?? "", { type: "url" })}
          {campo("verificacionFacebook", "Verificación de dominio de Facebook", texto("verificacionFacebook"), { maxLength: 64 }, "El código de la meta «facebook-domain-verification» (14.3).")}
        </fieldset>
        <fieldset className={p.grupo}>
          <legend>Reglas</legend>
          {campo("topeBrevesPorcentaje", "Tope de Breves por día (%)", String(typeof a.topeBrevesPorcentaje === "number" ? a.topeBrevesPorcentaje : 30), { type: "number", min: 0, max: 100 })}
        </fieldset>
        <fieldset className={p.grupo}>
          <legend>ads.txt (publicidad de Google)</legend>
          <label htmlFor="adsTxt">Contenido de /ads.txt</label>
          <textarea id="adsTxt" name="adsTxt" defaultValue={texto("adsTxt")} className={estilos.entrada} rows={4} maxLength={10_000} />
        </fieldset>
        <Boton type="submit">Guardar ajustes</Boton>
      </form>
    </>
  );
}
