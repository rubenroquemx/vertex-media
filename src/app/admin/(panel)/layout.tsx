import type { Metadata } from "next";
import Link from "next/link";
import { Boton, CampoCsrf } from "@/components/admin/ui";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { salir } from "../(acceso)/acciones";
import { crearNota } from "./notas/acciones";
import { MenuLateral, type GrupoMenu } from "./MenuLateral";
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

  const grupos: GrupoMenu[] = [
    {
      enlaces: [
        { href: "/admin", texto: "Escritorio", icono: "⌂" },
        { href: "/admin/notas", texto: "Notas", icono: "✎" },
        { href: "/admin/fototeca", texto: "Fototeca", icono: "▣" },
        ...(esEditor
          ? [
              { href: "/admin/portada", texto: "Portada", icono: "▦" },
              { href: "/admin/historias", texto: "Historias", icono: "◔" },
              { href: "/admin/etiquetas", texto: "Etiquetas", icono: "#" },
              { href: "/admin/glosario", texto: "Glosario", icono: "¶" },
            ]
          : []),
      ],
    },
    ...(esAdmin
      ? [
          {
            titulo: "Administración",
            enlaces: [
              { href: "/admin/secciones", texto: "Secciones", icono: "▤" },
              { href: "/admin/usuarios", texto: "Usuarios", icono: "◎" },
              { href: "/admin/boletin", texto: "Boletín", icono: "✉" },
              { href: "/admin/paginas", texto: "Páginas", icono: "▢" },
              { href: "/admin/publicidad", texto: "Publicidad", icono: "◇" },
              { href: "/admin/avisos", texto: "Avisos Vertex", icono: "↗" },
              { href: "/admin/ajustes", texto: "Ajustes", icono: "⚙" },
              { href: "/admin/auditoria", texto: "Bitácora", icono: "☰" },
              { href: "/admin/estado", texto: "Estado del sistema", icono: "◉" },
            ],
          },
        ]
      : []),
  ];

  return (
    <div className={s.contenedor}>
      <a className={s.saltar} href="#contenido">
        Saltar al contenido
      </a>
      <MenuLateral
        grupos={grupos}
        accionPrincipal={
          <form action={crearNota}>
            <CampoCsrf token={csrf} />
            <Boton type="submit">
              + Nueva nota
            </Boton>
          </form>
        }
        pie={
          <>
            <Link href="/admin/cuenta" className={s.cuenta}>
              <span className={s.cuentaNombre}>{usuario.nombre}</span>
              <span className={s.cuentaRol}>{ROLES[usuario.rol]} · Mi cuenta</span>
            </Link>
            <form action={salir}>
              <CampoCsrf token={csrf} />
              <button type="submit" className={s.salir}>
                Salir
              </button>
            </form>
          </>
        }
      />
      <main id="contenido" className={s.contenido} tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
