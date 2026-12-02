import Link from "next/link";
import { notFound } from "next/navigation";
import type { NodoTipTap } from "@/lib/notas/documento";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { EditorPagina } from "../EditorPagina";
import n from "../../notas/notas.module.css";

export const metadata = { title: "Editar página" };

export default async function EditarPagina({ params }: { params: Promise<{ slug: string }> }) {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "paginas.administrar");
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) notFound();
  const p = await prisma.page.findFirst({ where: { slug, deletedAt: null } });
  if (!p) notFound();
  return (
    <>
      <p>
        <Link href="/admin/paginas">← Páginas</Link>
        {p.publicada ? (
          <>
            {" · "}
            <a href={`/${p.slug}`} target="_blank" rel="noopener">
              Ver en el portal ↗
            </a>
          </>
        ) : null}
      </p>
      <h1 className={n.titulo}>{p.titulo}</h1>
      <EditorPagina csrf={csrf} slug={p.slug} tituloInicial={p.titulo} cuerpo={p.cuerpo as unknown as NodoTipTap} publicadaInicial={p.publicada} />
    </>
  );
}
