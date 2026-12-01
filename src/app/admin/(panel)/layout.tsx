import type { Metadata } from "next";
import Link from "next/link";
import { Boton, CampoCsrf } from "@/components/admin/ui";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { salir } from "../(acceso)/acciones";
import s from "./panel.module.css";

export const metadata: Metadata = {
  title: { default: "Panel · Vertex", template: "%s · Panel Vertex" },
  robots: { index: false, follow: false },
};

const ROLES = { ADMIN: "Administrador", EDITOR: "Editor", REDACTOR: "Redactor" } as const;

export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const { usuario, csrf } = await requerirSesion();
  const esAdmin = usuario.rol === "ADMIN";
  const esEditor = esAdmin || usuario.rol === "EDITOR";

  return (
    <div className={s.contenedor}>
      <a className={s.saltar} href="#contenido">
        Saltar al contenido
      </a>
      <header className={s.barra}>
        <Link href="/admin" className={s.marca}>
          Vertex <span>Panel</span>
        </Link>
        <nav aria-label="Panel" className={s.menu}>
          <Link href="/admin">Escritorio</Link>
          <Link href="/admin/notas">Notas</Link>
          {esEditor ? <Link href="/admin/etiquetas">Etiquetas</Link> : null}
          {esAdmin ? <Link href="/admin/secciones">Secciones</Link> : null}
          {esAdmin ? <Link href="/admin/usuarios">Usuarios</Link> : null}
          {esAdmin ? <Link href="/admin/auditoria">Auditoría</Link> : null}
          {esAdmin ? <Link href="/admin/estado">Estado</Link> : null}
        </nav>
        <div className={s.usuario}>
          <Link href="/admin/cuenta">
            {usuario.nombre} · {ROLES[usuario.rol]}
          </Link>
          <form action={salir}>
            <CampoCsrf token={csrf} />
            <Boton variante="texto" type="submit">
              Salir
            </Boton>
          </form>
        </div>
      </header>
      <main id="contenido" className={s.contenido}>
        {children}
      </main>
    </div>
  );
}
