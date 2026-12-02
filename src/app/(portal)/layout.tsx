import type { Metadata } from "next";
import { Cabecera } from "@/components/portal/Cabecera";
import { Pie } from "@/components/portal/Pie";
import { datosSitio } from "@/server/portal/sitio";
import { anunciosVigentes } from "@/server/portal/anuncios";
import { env } from "@/server/env";
import { AvisoCookies } from "@/components/portal/publicidad/Clientes";
import s from "@/components/portal/portal.module.css";

/** Verificación del dominio en Facebook Business (14.3), configurable en Ajustes. */
export async function generateMetadata(): Promise<Metadata> {
  const sitio = await datosSitio();
  return sitio.verificacionFacebook ? { other: { "facebook-domain-verification": sitio.verificacionFacebook } } : {};
}

export default async function LayoutPortal({ children }: { children: React.ReactNode }) {
  const [sitio, anuncios] = await Promise.all([datosSitio(), anunciosVigentes()]);
  // El aviso de cookies solo aparece cuando hay anuncios de Google activos (10.6).
  const hayAdsense = Boolean(env().ADSENSE_CLIENTE) && anuncios.some((a) => a.tipo === "ADSENSE");
  return (
    <>
      <a className={s.saltar} href="#contenido">
        Saltar al contenido
      </a>
      <div className={s.envoltura}>
        <Cabecera sitio={sitio} />
      </div>
      <main id="contenido" tabIndex={-1}>
        {children}
      </main>
      <Pie sitio={sitio} />
      {hayAdsense ? <AvisoCookies /> : null}
    </>
  );
}
