"use client";

import { useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { Aviso, Boton, Campo, Entrada } from "@/components/admin/ui";
import { extensiones } from "@/components/editor/extensiones";
import { BarraHerramientas, type BloqueInsertable } from "@/components/editor/BarraHerramientas";
import { DialogoBloque } from "@/components/editor/DialogoBloque";
import { marcasPendientes, textoPlano, type NodoTipTap } from "@/lib/notas/documento";
import { guardarPagina } from "./acciones";
import s from "@/components/editor/editor.module.css";

/** Editor de una página institucional o legal: el mismo editor de texto de las notas. */
export function EditorPagina({
  csrf,
  slug,
  tituloInicial,
  cuerpo,
  publicadaInicial,
}: {
  csrf: string;
  slug: string;
  tituloInicial: string;
  cuerpo: NodoTipTap;
  publicadaInicial: boolean;
}) {
  const [titulo, setTitulo] = useState(tituloInicial);
  const [publicada, setPublicada] = useState(publicadaInicial);
  const [texto, setTexto] = useState(() => textoPlano(cuerpo));
  const [dialogo, setDialogo] = useState<BloqueInsertable | null>(null);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const editor = useEditor({
    extensions: extensiones,
    content: cuerpo,
    immediatelyRender: false,
    editorProps: { attributes: { class: s.areaTexto!, "aria-label": "Texto de la página", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => setTexto(textoPlano(e.getJSON() as NodoTipTap)),
  });
  const marcas = marcasPendientes(titulo, texto);

  async function guardar() {
    if (!editor) return;
    setMensaje(null);
    const r = await guardarPagina({ csrf, slug, titulo, cuerpo: JSON.parse(JSON.stringify(editor.getJSON())), publicada });
    setMensaje(r.ok ? { ok: true, texto: publicada ? "Guardada y publicada." : "Guardada (sin publicar)." } : { ok: false, texto: r.mensaje });
  }

  return (
    <div>
      {mensaje ? <Aviso tipo={mensaje.ok ? "ok" : "error"}>{mensaje.texto}</Aviso> : null}
      {marcas.length ? (
        <Aviso tipo="atencion">
          Faltan datos antes de publicar: {marcas.slice(0, 6).join(" · ")}
          {marcas.length > 6 ? "…" : ""}
        </Aviso>
      ) : null}
      <Campo etiqueta="Título" id="p-titulo">
        <Entrada id="p-titulo" value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} />
      </Campo>
      <div className={s.etiquetaCuerpo}>Texto de la página</div>
      {editor ? (
        <div className={s.editor}>
          <BarraHerramientas editor={editor} alInsertar={setDialogo} deshabilitado={false} />
          <EditorContent editor={editor} />
        </div>
      ) : (
        <p>Cargando el editor…</p>
      )}
      <label className={s.casillaBreve}>
        <input type="checkbox" checked={publicada} onChange={(e) => setPublicada(e.target.checked)} /> Publicada (se ve en el portal y en el pie)
      </label>
      <div>
        <Boton type="button" onClick={() => void guardar()}>
          Guardar
        </Boton>
      </div>
      <DialogoBloque
        tipo={dialogo}
        imagenes={[]}
        alCerrar={() => setDialogo(null)}
        alConfirmar={(tipo, attrs) => {
          setDialogo(null);
          if (!editor) return;
          if (tipo === "enlace") {
            if (!attrs.url) editor.chain().focus().extendMarkRange("link").unsetLink().run();
            else editor.chain().focus().extendMarkRange("link").setLink({ href: attrs.url }).run();
            return;
          }
          editor.chain().focus().insertContent({ type: tipo, attrs }).run();
        }}
      />
    </div>
  );
}
