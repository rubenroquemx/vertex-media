import type { Metadata } from "next";
import { Persona } from "@/components/portal/Persona";
import { equipo } from "@/server/portal/listados";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";
import s from "@/components/portal/listado.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const sitio = await datosSitio();
  return metadatosPagina({ titulo: "Equipo", descripcion: `Quién escribe y edita ${sitio.nombre}.`, ruta: "/equipo", medio: sitio.nombre });
}

const ROL = { ADMIN: "Dirección editorial", EDITOR: "Edición", REDACTOR: "Redacción" } as const;

/** Equipo (14.1): cada autor y editor con foto, cargo, bio corta y enlace a su página. */
export default async function Equipo() {
  const [lista, sitio] = await Promise.all([equipo(), datosSitio()]);
  return (
    <div className={s.listado}>
      <header className={s.cabecera}>
        <h1>Equipo</h1>
        <div className={s.descripcion}>
          <p>Las personas que reportean, escriben y editan {sitio.nombre}. Cada nota lleva la firma de quien la hizo.</p>
        </div>
      </header>
      <ul className={s.personas}>
        {lista.map((p) => (
          <Persona key={p.slug} nombre={p.nombre} ruta={`/autor/${p.slug}`} foto={p.foto} lineas={[p.cargo ?? ROL[p.rol], p.bio]} />
        ))}
      </ul>
    </div>
  );
}
