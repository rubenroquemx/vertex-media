"use client";

import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import s from "./editor.module.css";

export type BloqueInsertable = "imagen" | "video" | "cajaContexto" | "cajaVerificacion" | "documento" | "enlace";

export function BarraHerramientas({
  editor,
  alInsertar,
  deshabilitado,
}: {
  editor: Editor;
  alInsertar: (tipo: BloqueInsertable) => void;
  deshabilitado: boolean;
}) {
  const estado = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      negrita: e.isActive("bold"),
      cursiva: e.isActive("italic"),
      lista: e.isActive("bulletList"),
      numerada: e.isActive("orderedList"),
      cita: e.isActive("citaDestacada"),
      enlace: e.isActive("link"),
    }),
  });

  const boton = (etiqueta: string, activo: boolean, accion: () => void, texto: string) => (
    <button
      type="button"
      className={activo ? s.herramientaActiva : s.herramienta}
      aria-pressed={activo}
      aria-label={etiqueta}
      title={etiqueta}
      disabled={deshabilitado}
      onClick={accion}
    >
      {texto}
    </button>
  );

  const c = () => editor.chain().focus();

  return (
    <div className={s.barra} role="toolbar" aria-label="Formato del texto">
      {boton("Subtítulo H2", estado.h2, () => c().toggleHeading({ level: 2 }).run(), "H2")}
      {boton("Subtítulo H3", estado.h3, () => c().toggleHeading({ level: 3 }).run(), "H3")}
      {boton("Negrita", estado.negrita, () => c().toggleBold().run(), "B")}
      {boton("Cursiva", estado.cursiva, () => c().toggleItalic().run(), "I")}
      {boton("Enlace", estado.enlace, () => alInsertar("enlace"), "🔗")}
      {boton("Lista", estado.lista, () => c().toggleBulletList().run(), "• Lista")}
      {boton("Lista numerada", estado.numerada, () => c().toggleOrderedList().run(), "Numerada")}
      {boton("Cita destacada", estado.cita, () => c().toggleNode("citaDestacada", "paragraph").run(), "❝ Cita")}
      <span className={s.separador} aria-hidden="true" />
      {boton("Insertar imagen", false, () => alInsertar("imagen"), "Imagen")}
      {boton("Insertar video", false, () => alInsertar("video"), "Video")}
      {boton("Insertar caja de contexto", false, () => alInsertar("cajaContexto"), "Contexto")}
      {boton("Insertar caja de verificación", false, () => alInsertar("cajaVerificacion"), "Verificación")}
      {boton("Insertar documento adjunto", false, () => alInsertar("documento"), "Documento")}
    </div>
  );
}
