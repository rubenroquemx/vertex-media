import { Cabecera } from "@/components/portal/Cabecera";
import { Pie } from "@/components/portal/Pie";
import { datosSitio } from "@/server/portal/sitio";
import s from "@/components/portal/portal.module.css";

export default async function LayoutPortal({ children }: { children: React.ReactNode }) {
  const sitio = await datosSitio();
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
    </>
  );
}
