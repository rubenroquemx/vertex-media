import { notFound } from "next/navigation";
import { z } from "zod";
import { EditorNota } from "@/components/editor/EditorNota";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { datosEditor } from "@/server/notas/vistas";

export const metadata = { title: "Editar nota" };

export default async function PaginaEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { usuario, csrf } = await requerirSesion();
  const datos = await datosEditor(id, usuario);
  if (!datos) notFound();
  return (
    <EditorNota
      // Se vuelve a montar cuando cambia el estado (publicar, programar…) para tomar la versión nueva.
      key={`${datos.nota.estado}-${datos.nota.version}-${datos.registro.updatedAt.getTime()}`}
      csrf={csrf}
      nota={datos.nota}
      opciones={datos.opciones}
      permisos={datos.permisos}
    />
  );
}
