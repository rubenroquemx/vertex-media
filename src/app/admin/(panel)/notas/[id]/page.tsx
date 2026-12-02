import { notFound } from "next/navigation";
import { z } from "zod";
import { EditorNota } from "@/components/editor/EditorNota";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { datosEditor } from "@/server/notas/vistas";

export const metadata = { title: "Editar nota" };

export default async function PaginaEditor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string }>;
}) {
  const { id } = await params;
  const restaurada = /^[0-9a-z-]{1,40}$/.test((await searchParams).v ?? "") ? (await searchParams).v : "";
  if (!z.uuid().safeParse(id).success) notFound();
  const { usuario, csrf } = await requerirSesion();
  const datos = await datosEditor(id, usuario);
  if (!datos) notFound();
  return (
    <EditorNota
      // Se vuelve a montar cuando cambia el estado (publicar, programar…) o al restaurar una versión.
      // Guardar no lo vuelve a montar: el editor ya tiene lo guardado y conserva el aviso "Guardado".
      key={`${datos.nota.estado}-${restaurada}`}
      csrf={csrf}
      nota={datos.nota}
      opciones={datos.opciones}
      permisos={datos.permisos}
    />
  );
}
