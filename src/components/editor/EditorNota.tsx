"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { EditorContent, useEditor } from "@tiptap/react";
import { Aviso, Boton, Campo, Entrada, estilos } from "@/components/admin/ui";
import { checklistAprobado, revisarChecklist, TITULAR_MAX, type PuntoChecklist } from "@/lib/notas/checklist";
import { textoPlano, contarPalabras, type NodoTipTap } from "@/lib/notas/documento";
import {
  GRUPOS_AFECTADOS,
  MAX_GRUPOS,
  palabrasPropias,
  PISO_PALABRAS,
  POR_QUE_TE_IMPORTA_MAX,
  type GrupoAfectado,
} from "@/lib/notas/lectura";
import { cambiarEstado, crearEtiquetaDesdeNota, guardarNota, latido, revisarCanibalizacion } from "@/app/admin/(panel)/notas/acciones";
import { revisarSeo } from "@/lib/notas/seo";
import { PanelSeo, type CamposSeo } from "./PanelSeo";
import { extensiones } from "./extensiones";
import { BarraHerramientas, type BloqueInsertable } from "./BarraHerramientas";
import { DialogoBloque } from "./DialogoBloque";
import { DatosImagen, ZonaSubida } from "./SubirImagen";
import { SelectorEtiquetas, type EtiquetaOpcion } from "./SelectorEtiquetas";
import { EditorBloques } from "./EditorBloques";
import { CambiarImagen, MAX_USOS_MES } from "./CambiarImagen";
import { EditorFuentes } from "./EditorFuentes";
import type { MediaInfo, NotaEditor, OpcionesEditor, PermisosEditor } from "./tipos";
import s from "./editor.module.css";

const ESTADOS = {
  BORRADOR: "Borrador",
  EN_REVISION: "En revisión",
  PROGRAMADA: "Programada",
  PUBLICADA: "Publicada",
  RETIRADA: "Retirada",
} as const;

const AUTOGUARDADO_MS = 10_000;

type Campos = Pick<
  NotaEditor,
  | "titular"
  | "bajada"
  | "quePaso"
  | "porQueImporta"
  | "queSigue"
  | "cobertura"
  | "tipo"
  | "seccionId"
  | "municipioId"
  | "tagIds"
  | "imagen"
  | "impactoTabasco"
  | "impactoNacional"
  | "gruposAfectados"
  | "queFaltaSaber"
  | "bloques"
  | "esBreve"
  | "metodo"
  | "fuentes"
  | "pregunta"
  | "incluirEnHistorias"
  | "tituloCorto"
  | keyof CamposSeo
>;

export function EditorNota({
  csrf,
  nota,
  opciones,
  permisos,
}: {
  csrf: string;
  nota: NotaEditor;
  opciones: OpcionesEditor;
  permisos: PermisosEditor;
}) {
  const router = useRouter();
  const [campos, setCampos] = useState<Campos>({
    titular: nota.titular === "Sin título" ? "" : nota.titular,
    bajada: nota.bajada,
    quePaso: nota.quePaso,
    porQueImporta: nota.porQueImporta,
    queSigue: nota.queSigue,
    cobertura: nota.cobertura,
    tipo: nota.tipo,
    seccionId: nota.seccionId,
    municipioId: nota.municipioId,
    tagIds: nota.tagIds,
    imagen: nota.imagen,
    impactoTabasco: nota.impactoTabasco,
    impactoNacional: nota.impactoNacional,
    gruposAfectados: nota.gruposAfectados,
    queFaltaSaber: nota.queFaltaSaber,
    bloques: nota.bloques,
    esBreve: nota.esBreve,
    metodo: nota.metodo,
    fuentes: nota.fuentes,
    pregunta: nota.pregunta,
    incluirEnHistorias: nota.incluirEnHistorias,
    tituloCorto: nota.tituloCorto,
    seoTitulo: nota.seoTitulo,
    seoDescripcion: nota.seoDescripcion,
    palabraClave: nota.palabraClave,
    palabrasSecundarias: nota.palabrasSecundarias,
    socialTitulo: nota.socialTitulo,
    socialDescripcion: nota.socialDescripcion,
  });
  const [version, setVersion] = useState(nota.version);
  const [sucio, setSucio] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error" | "atencion"; texto: string } | null>(null);
  const [ultimoGuardado, setUltimoGuardado] = useState<string | null>(null);
  const [conflicto, setConflicto] = useState(false);
  const [otros, setOtros] = useState<string[]>([]);
  const [dialogo, setDialogo] = useState<BloqueInsertable | null>(null);
  const [imagenes, setImagenes] = useState<MediaInfo[]>(opciones.imagenes);
  const [cuerpoTexto, setCuerpoTexto] = useState(() => textoPlano(nota.cuerpo));
  const [propias, setPropias] = useState(() => palabrasPropias(nota.cuerpo));
  const [doc, setDoc] = useState<NodoTipTap>(nota.cuerpo);
  const [canibalizacion, setCanibalizacion] = useState<{ titular: string; ruta: string | null } | null>(null);
  const [tipoCambio, setTipoCambio] = useState<"actualizacion" | "correccion">("actualizacion");
  const [textoCorreccion, setTextoCorreccion] = useState("");
  const [fechaProgramar, setFechaProgramar] = useState(nota.programadaPara ?? "");
  const [motivoRetiro, setMotivoRetiro] = useState("");
  const [etiquetas, setEtiquetas] = useState<EtiquetaOpcion[]>(opciones.etiquetas);
  const [checklistServidor, setChecklistServidor] = useState<PuntoChecklist[] | null>(null);

  const publicadaOProgramada = nota.estado === "PUBLICADA" || nota.estado === "PROGRAMADA";
  const soloLectura = !permisos.editar || nota.estado === "RETIRADA";
  const autoguardar = !soloLectura && !publicadaOProgramada;

  const editor = useEditor({
    extensions: extensiones,
    content: nota.cuerpo,
    editable: !soloLectura,
    immediatelyRender: false,
    editorProps: { attributes: { class: s.areaTexto!, "aria-label": "Cuerpo de la nota", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => {
      setSucio(true);
      const doc = e.getJSON() as NodoTipTap;
      setCuerpoTexto(textoPlano(doc));
      setPropias(palabrasPropias(doc));
      setDoc(doc);
    },
  });

  const cambiar = <K extends keyof Campos>(k: K, v: Campos[K]) => {
    setCampos((c) => ({ ...c, [k]: v }));
    setSucio(true);
  };

  // Canibalización (12.1): se consulta al servidor cuando la palabra clave deja de cambiar.
  useEffect(() => {
    const clave = campos.palabraClave.trim();
    const t = setTimeout(
      () => {
        if (!clave) setCanibalizacion(null);
        else revisarCanibalizacion({ csrf, id: nota.id, palabraClave: clave }).then(setCanibalizacion, () => setCanibalizacion(null));
      },
      clave ? 800 : 0,
    );
    return () => clearTimeout(t);
  }, [campos.palabraClave, csrf, nota.id]);

  const reglasSeo = useMemo(
    () =>
      revisarSeo({
        titular: campos.titular,
        bajada: campos.bajada,
        seoTitulo: campos.seoTitulo,
        seoDescripcion: campos.seoDescripcion,
        palabraClave: campos.palabraClave,
        palabrasSecundarias: campos.palabrasSecundarias,
        cuerpo: doc,
        imagenAlt: campos.imagen?.alt ?? null,
        canibalizacion,
        sitio: opciones.sitio,
      }),
    [campos, doc, canibalizacion, opciones.sitio],
  );

  const checklist = useMemo(
    () =>
      revisarChecklist({
        titular: campos.titular,
        bajada: campos.bajada,
        quePaso: campos.quePaso,
        porQueImporta: campos.porQueImporta,
        queSigue: campos.queSigue,
        cuerpoTexto,
        cobertura: campos.cobertura,
        tipo: campos.tipo,
        seccionId: campos.seccionId,
        numEtiquetas: campos.tagIds.length,
        imagen: campos.imagen,
        bloques: campos.bloques,
        palabrasPropias: propias,
        esBreve: campos.esBreve,
        queFaltaSaber: campos.queFaltaSaber,
        seo: reglasSeo,
      }),
    [campos, cuerpoTexto, propias, reglasSeo],
  );
  const aprobado = checklistAprobado(checklist);

  const guardar = useCallback(
    async (manual: boolean): Promise<boolean> => {
      if (!editor || soloLectura || guardando || conflicto) return false;
      if (nota.estado === "PUBLICADA" && tipoCambio === "correccion" && !textoCorreccion.trim()) {
        setMensaje({ tipo: "error", texto: "Explica en una línea qué se corrigió." });
        return false;
      }
      setGuardando(true);
      const r = await guardarNota({
        csrf,
        id: nota.id,
        versionEsperada: version,
        manual,
        datos: {
          ...campos,
          titular: campos.titular,
          imagenId: campos.imagen?.id ?? null,
          imagen: undefined,
          // Fuentes sin dirección ni medio no se mandan (filas recién agregadas y vacías).
          pregunta:
            campos.pregunta && campos.pregunta.pregunta.trim()
              ? { pregunta: campos.pregunta.pregunta, opciones: campos.pregunta.opciones.filter((o) => o.trim()) }
              : null,
          fuentes: campos.fuentes
            .filter((f) => f.url.trim() || f.medio.trim())
            .map((f) => ({ ...f, enfoque: f.enfoque ?? null })),
          // JSON plano: los atributos de TipTap (H2/H3) no son objetos planos y las acciones del servidor no los transmiten (D64).
          cuerpo: JSON.parse(JSON.stringify(editor.getJSON())),
        },
        cambioPublicado:
          nota.estado === "PUBLICADA"
            ? tipoCambio === "correccion"
              ? { tipo: "correccion", texto: textoCorreccion }
              : { tipo: "actualizacion" }
            : undefined,
      });
      setGuardando(false);
      if (!r.ok) {
        if (r.conflicto) setConflicto(true);
        setMensaje({ tipo: "error", texto: r.mensaje });
        return false;
      }
      setVersion(r.version);
      setSucio(false);
      setUltimoGuardado(new Intl.DateTimeFormat("es-MX", { timeStyle: "short", timeZone: "America/Mexico_City" }).format(new Date()));
      if (manual) {
        setMensaje({ tipo: "ok", texto: nota.estado === "PUBLICADA" ? "Cambios publicados." : "Guardado." });
        setTextoCorreccion("");
        if (nota.estado === "PUBLICADA") router.refresh();
      }
      return true;
    },
    [editor, soloLectura, guardando, conflicto, nota.estado, nota.id, tipoCambio, textoCorreccion, csrf, version, campos, router],
  );

  // Autoguardado cada 10 s (solo borradores y notas en revisión; DECISIONES D24) y latido de presencia.
  const guardarRef = useRef(guardar);
  useEffect(() => {
    guardarRef.current = guardar;
  }, [guardar]);
  const sucioRef = useRef(sucio);
  useEffect(() => {
    sucioRef.current = sucio;
  }, [sucio]);

  useEffect(() => {
    let activo = true;
    const tic = async () => {
      if (autoguardar && sucioRef.current) await guardarRef.current(false);
      try {
        const lista = await latido({ csrf, id: nota.id });
        if (activo) setOtros(lista);
      } catch {
        /* sin conexión: se reintenta en el siguiente latido */
      }
    };
    void tic();
    const t = setInterval(tic, AUTOGUARDADO_MS);
    return () => {
      activo = false;
      clearInterval(t);
    };
  }, [autoguardar, csrf, nota.id]);

  // Aviso al salir con cambios sin guardar.
  useEffect(() => {
    const antes = (e: BeforeUnloadEvent) => {
      if (sucioRef.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", antes);
    return () => window.removeEventListener("beforeunload", antes);
  }, []);

  async function transicion(accion: "revision" | "borrador" | "publicar" | "programar" | "retirar") {
    setMensaje(null);
    setChecklistServidor(null);
    if (sucio && !publicadaOProgramada && !(await guardar(true))) return;
    if (accion === "publicar" && !window.confirm("¿Publicar esta nota ahora?")) return;
    if (accion === "retirar" && !window.confirm("La nota dejará de verse y su dirección responderá 410. ¿Retirarla?")) return;
    const r = await cambiarEstado({ csrf, id: nota.id, accion, fecha: fechaProgramar, motivo: motivoRetiro });
    if (!r.ok) {
      if (r.checklist) setChecklistServidor(r.checklist);
      setMensaje({ tipo: "error", texto: r.mensaje });
      return;
    }
    setSucio(false);
    router.refresh();
  }

  function insertarBloque(tipo: BloqueInsertable, attrs: Record<string, string>) {
    if (!editor) return;
    setDialogo(null);
    if (tipo === "enlace") {
      if (!attrs.url) editor.chain().focus().extendMarkRange("link").unsetLink().run();
      else editor.chain().focus().extendMarkRange("link").setLink({ href: attrs.url }).run();
      return;
    }
    editor.chain().focus().insertContent({ type: tipo, attrs }).run();
  }

  async function crearEtiqueta(nombre: string): Promise<EtiquetaOpcion | { error: string }> {
    const r = await crearEtiquetaDesdeNota({ csrf, nombre });
    if (!r.ok) return { error: r.mensaje };
    setEtiquetas((l) => (l.some((t) => t.id === r.etiqueta.id) ? l : [...l, r.etiqueta]));
    return r.etiqueta;
  }

  const palabras = contarPalabras(cuerpoTexto);
  const textoArea = (id: keyof Campos, etiqueta: string, ayuda: string, max: number) => (
    <Campo etiqueta={etiqueta} id={`f-${id}`} ayuda={ayuda}>
      <textarea
        id={`f-${id}`}
        className={estilos.entrada}
        value={(campos[id] as string) ?? ""}
        maxLength={max}
        readOnly={soloLectura}
        onChange={(e) => cambiar(id, e.target.value as never)}
      />
    </Campo>
  );

  return (
    <div className={s.contenedor}>
      <div className={s.cabecera}>
        <span className={s.estado} data-estado={nota.estado}>
          {ESTADOS[nota.estado]}
        </span>
        <span className={s.guardado} aria-live="polite">
          {guardando ? "Guardando…" : sucio ? "Cambios sin guardar" : ultimoGuardado ? `Guardado a las ${ultimoGuardado}` : ""}
        </span>
        <span className={s.autor}>Autor: {nota.autorNombre}</span>
      </div>

      {otros.length > 0 ? (
        <Aviso tipo="atencion">
          {otros.join(", ")} también {otros.length > 1 ? "tienen" : "tiene"} esta nota abierta. Coordínense para no
          perder cambios.
        </Aviso>
      ) : null}
      {conflicto ? (
        <Aviso tipo="error">
          Alguien más guardó esta nota. Copia lo que necesites y{" "}
          <button type="button" className={estilos.botonTexto} onClick={() => window.location.reload()}>
            recarga la página
          </button>
          .
        </Aviso>
      ) : null}
      {mensaje ? <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso> : null}
      {soloLectura && nota.estado !== "RETIRADA" ? (
        <Aviso tipo="atencion">Puedes ver esta nota, pero no editarla.</Aviso>
      ) : null}
      {nota.estado === "RETIRADA" ? <Aviso tipo="atencion">Nota retirada. Motivo: {nota.motivoRetiro}</Aviso> : null}

      <div className={s.columnas}>
        <div className={s.principal}>
          <Campo etiqueta="Titular" id="f-titular" ayuda={`${campos.titular.length} de ${TITULAR_MAX} caracteres`}>
            <textarea
              id="f-titular"
              className={`${estilos.entrada} ${s.titular}`}
              value={campos.titular}
              maxLength={200}
              rows={2}
              readOnly={soloLectura}
              placeholder="Escribe el titular"
              aria-invalid={campos.titular.length > TITULAR_MAX}
              onChange={(e) => cambiar("titular", e.target.value.replace(/\n/g, " "))}
            />
          </Campo>
          {textoArea("bajada", "Bajada", "Una o dos frases que completan el titular.", 600)}
          <section className={s.lecturaEditor} aria-labelledby="lectura-editor-titulo">
            <h2 id="lectura-editor-titulo">La lectura de Vertex</h2>
            <p className={s.ayudaSeccion}>La tarjeta que abre la nota: el lector la entiende en 5 segundos.</p>
            {textoArea(
              "porQueImporta",
              "Por qué te importa",
              `${campos.porQueImporta.length} de ${POR_QUE_TE_IMPORTA_MAX} caracteres. El efecto concreto para el lector de Tabasco.`,
              POR_QUE_TE_IMPORTA_MAX + 100,
            )}
            <div className={s.camposFijos}>
              {textoArea("quePaso", "Qué pasó", "El hecho central en una o dos líneas.", 1500)}
              {textoArea("queSigue", "Qué sigue", "Próxima fecha, votación o plazo.", 1500)}
            </div>
            <div className={s.camposFila}>
              {(["impactoTabasco", "impactoNacional"] as const).map((k) => (
                <Campo key={k} etiqueta={k === "impactoTabasco" ? "Impacto en Tabasco" : "Impacto nacional"} id={`f-${k}`}>
                  <select
                    id={`f-${k}`}
                    className={estilos.entrada}
                    value={campos[k] ?? ""}
                    disabled={soloLectura}
                    onChange={(e) => cambiar(k, e.target.value ? Number(e.target.value) : null)}
                  >
                    <option value="">Sin indicar</option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} de 5
                      </option>
                    ))}
                  </select>
                </Campo>
              ))}
            </div>
            <fieldset className={s.grupos}>
              <legend>A quién afecta (máximo {MAX_GRUPOS})</legend>
              {(Object.keys(GRUPOS_AFECTADOS) as GrupoAfectado[]).map((g) => {
                const marcado = campos.gruposAfectados.includes(g);
                return (
                  <label key={g}>
                    <input
                      type="checkbox"
                      checked={marcado}
                      disabled={soloLectura || (!marcado && campos.gruposAfectados.length >= MAX_GRUPOS)}
                      onChange={(e) =>
                        cambiar(
                          "gruposAfectados",
                          e.target.checked ? [...campos.gruposAfectados, g] : campos.gruposAfectados.filter((x) => x !== g),
                        )
                      }
                    />{" "}
                    <span aria-hidden="true">{GRUPOS_AFECTADOS[g].icono}</span> {GRUPOS_AFECTADOS[g].texto}
                  </label>
                );
              })}
            </fieldset>
            {textoArea("queFaltaSaber", "Qué falta saber (opcional)", "Una pregunta abierta o un dato sin confirmar.", 300)}
          </section>

          <EditorBloques bloques={campos.bloques} alCambiar={(b) => cambiar("bloques", b)} deshabilitado={soloLectura} />

          <div className={s.etiquetaCuerpo} id="cuerpo-etiqueta">
            Cuerpo de la nota{" "}
            <span>
              {palabras} palabras · {propias} propias (sin citas)
            </span>
          </div>
          {editor ? (
            <div className={s.editor}>
              <BarraHerramientas editor={editor} alInsertar={setDialogo} deshabilitado={soloLectura} />
              <EditorContent editor={editor} />
            </div>
          ) : (
            <p>Cargando el editor…</p>
          )}

          <section className={s.fuentesEditor} aria-labelledby="pregunta-titulo">
            <h2 id="pregunta-titulo">Pregunta rápida (opcional)</h2>
            <p className={s.ayudaSeccion}>
              Va al final del texto. El lector ve los resultados al votar, siempre con la leyenda &quot;Sondeo no
              representativo; no es una encuesta&quot;. No se publica como dato en las notas.
            </p>
            {campos.pregunta ? (
              <>
                <Campo etiqueta="Pregunta" id="f-pregunta">
                  <Entrada
                    id="f-pregunta"
                    value={campos.pregunta.pregunta}
                    maxLength={160}
                    readOnly={soloLectura}
                    onChange={(e) => cambiar("pregunta", { ...campos.pregunta!, pregunta: e.target.value })}
                  />
                </Campo>
                {campos.pregunta.opciones.map((o, i) => (
                  <Campo key={i} etiqueta={`Opción ${i + 1}`} id={`f-opcion-${i}`}>
                    <Entrada
                      id={`f-opcion-${i}`}
                      value={o}
                      maxLength={60}
                      readOnly={soloLectura}
                      onChange={(e) =>
                        cambiar("pregunta", {
                          ...campos.pregunta!,
                          opciones: campos.pregunta!.opciones.map((x, j) => (j === i ? e.target.value : x)),
                        })
                      }
                    />
                  </Campo>
                ))}
                {!soloLectura ? (
                  <div className={estilos.fila}>
                    {campos.pregunta.opciones.length < 4 ? (
                      <button
                        type="button"
                        className={estilos.botonTexto}
                        onClick={() => cambiar("pregunta", { ...campos.pregunta!, opciones: [...campos.pregunta!.opciones, ""] })}
                      >
                        + Agregar opción
                      </button>
                    ) : null}
                    {campos.pregunta.opciones.length > 2 ? (
                      <button
                        type="button"
                        className={estilos.botonTexto}
                        onClick={() => cambiar("pregunta", { ...campos.pregunta!, opciones: campos.pregunta!.opciones.slice(0, -1) })}
                      >
                        Quitar la última opción
                      </button>
                    ) : null}
                    <button type="button" className={estilos.botonTexto} onClick={() => cambiar("pregunta", null)}>
                      Quitar la pregunta
                    </button>
                  </div>
                ) : null}
              </>
            ) : !soloLectura ? (
              <button type="button" className={estilos.botonTexto} onClick={() => cambiar("pregunta", { pregunta: "", opciones: ["", ""] })}>
                + Agregar pregunta rápida
              </button>
            ) : (
              <p className={s.dato}>Sin pregunta.</p>
            )}
          </section>

          <EditorFuentes fuentes={campos.fuentes} alCambiar={(f) => cambiar("fuentes", f)} deshabilitado={soloLectura} />
          {textoArea(
            "metodo",
            "Cómo hicimos esta nota (opcional)",
            "Fuentes consultadas, documentos revisados, a quién buscamos y quién no respondió. Se muestra al pie.",
            1500,
          )}
        </div>

        <aside className={s.lateral} aria-label="Datos de la nota">
          <section className={s.panel}>
            <h2>Publicación</h2>
            {nota.publicadaEnTexto ? <p className={s.dato}>Publicada: {nota.publicadaEnTexto}</p> : null}
            <p className={s.dato}>
              {propias} palabras propias{propias < PISO_PALABRAS ? ` (mínimo ${PISO_PALABRAS} o marcarla como Breve)` : ""}
            </p>
            <label className={s.casillaBreve}>
              <input
                type="checkbox"
                checked={campos.esBreve}
                disabled={soloLectura}
                onChange={(e) => cambiar("esBreve", e.target.checked)}
              />{" "}
              Breve (menos de {PISO_PALABRAS} palabras propias; fuera del sitemap de noticias)
            </label>
            <label className={s.casillaBreve}>
              <input
                type="checkbox"
                checked={campos.incluirEnHistorias}
                disabled={soloLectura}
                onChange={(e) => cambiar("incluirEnHistorias", e.target.checked)}
              />{" "}
              Incluir en historias del día
            </label>
            {campos.incluirEnHistorias ? (
              <Campo
                etiqueta="Titular corto para la historia"
                id="f-titulo-corto"
                ayuda={`${campos.tituloCorto.length} de 90. Si lo dejas vacío, se usa el titular. La foto usa el recorte 9:16 (ajústalo con su punto focal en la fototeca).`}
              >
                <Entrada
                  id="f-titulo-corto"
                  value={campos.tituloCorto}
                  maxLength={90}
                  readOnly={soloLectura}
                  onChange={(e) => cambiar("tituloCorto", e.target.value)}
                />
              </Campo>
            ) : null}
            {nota.rutaPublica && nota.estado === "PUBLICADA" ? (
              <p className={s.dato}>
                <a href={nota.rutaPublica} target="_blank" rel="noopener">
                  Ver en el portal ↗
                </a>
              </p>
            ) : null}

            {nota.estado === "PUBLICADA" && permisos.editar ? (
              <fieldset className={s.tipoCambio}>
                <legend>Al guardar, este cambio es:</legend>
                <label>
                  <input
                    type="radio"
                    name="tipoCambio"
                    checked={tipoCambio === "actualizacion"}
                    onChange={() => setTipoCambio("actualizacion")}
                  />{" "}
                  Actualización (información nueva)
                </label>
                {permisos.corregir ? (
                  <label>
                    <input
                      type="radio"
                      name="tipoCambio"
                      checked={tipoCambio === "correccion"}
                      onChange={() => setTipoCambio("correccion")}
                    />{" "}
                    Corrección pública (había un error)
                  </label>
                ) : null}
                {tipoCambio === "correccion" ? (
                  <Campo etiqueta="Qué se corrigió" id="f-correccion" ayuda="Se muestra en la nota y en la página de Correcciones.">
                    <Entrada
                      id="f-correccion"
                      value={textoCorreccion}
                      maxLength={500}
                      onChange={(e) => setTextoCorreccion(e.target.value)}
                    />
                  </Campo>
                ) : null}
              </fieldset>
            ) : null}

            <div className={s.acciones}>
              {!soloLectura ? (
                <Boton type="button" onClick={() => void guardar(true)} disabled={guardando || conflicto}>
                  {nota.estado === "PUBLICADA" ? "Guardar y publicar cambios" : "Guardar"}
                </Boton>
              ) : null}
              {nota.estado === "BORRADOR" && permisos.editar ? (
                <Boton type="button" variante="secundario" onClick={() => void transicion("revision")}>
                  Enviar a revisión
                </Boton>
              ) : null}
              {nota.estado === "EN_REVISION" && permisos.editar ? (
                <Boton type="button" variante="secundario" onClick={() => void transicion("borrador")}>
                  Devolver a borrador
                </Boton>
              ) : null}
              {permisos.publicar && ["BORRADOR", "EN_REVISION", "PROGRAMADA", "RETIRADA"].includes(nota.estado) ? (
                <Boton type="button" onClick={() => void transicion("publicar")} disabled={!aprobado}>
                  {nota.estado === "RETIRADA" ? "Publicar de nuevo" : "Publicar ahora"}
                </Boton>
              ) : null}
            </div>

            {permisos.publicar && !aprobado && ["BORRADOR", "EN_REVISION", "PROGRAMADA", "RETIRADA"].includes(nota.estado) ? (
              <p className={s.faltan} role="note">
                Para publicar o programar falta: {checklist.filter((p) => p.bloquea && !p.ok).map((p) => p.texto.toLowerCase()).join("; ")}.
              </p>
            ) : null}

            {permisos.publicar && ["BORRADOR", "EN_REVISION", "PROGRAMADA"].includes(nota.estado) ? (
              <div className={s.programar}>
                <Campo etiqueta="Programar para" id="f-programar" ayuda="Hora de Ciudad de México.">
                  <Entrada
                    id="f-programar"
                    type="datetime-local"
                    value={fechaProgramar}
                    onChange={(e) => setFechaProgramar(e.target.value)}
                  />
                </Campo>
                <div className={estilos.fila}>
                  <Boton
                    type="button"
                    variante="secundario"
                    disabled={!aprobado || !fechaProgramar}
                    onClick={() => void transicion("programar")}
                  >
                    {nota.estado === "PROGRAMADA" ? "Cambiar hora" : "Programar"}
                  </Boton>
                  {nota.estado === "PROGRAMADA" ? (
                    <Boton type="button" variante="texto" onClick={() => void transicion("borrador")}>
                      Cancelar programación
                    </Boton>
                  ) : null}
                </div>
              </div>
            ) : null}

            {permisos.publicar && nota.estado === "PUBLICADA" ? (
              <details className={s.retirar}>
                <summary>Retirar nota</summary>
                <Campo etiqueta="Motivo del retiro" id="f-retiro" ayuda="Queda en el registro.">
                  <Entrada id="f-retiro" value={motivoRetiro} maxLength={500} onChange={(e) => setMotivoRetiro(e.target.value)} />
                </Campo>
                <Boton type="button" variante="peligro" disabled={!motivoRetiro.trim()} onClick={() => void transicion("retirar")}>
                  Retirar
                </Boton>
              </details>
            ) : null}

            <p className={s.enlaces}>
              <Link href={`/admin/notas/${nota.id}/historial`}>Historial de cambios</Link>
              {" · "}
              <Link href={`/admin/vista-previa/${nota.id}`} target="_blank">
                Vista previa ↗
              </Link>
            </p>
          </section>

          <section className={s.panel} aria-labelledby="checklist-titulo">
            <h2 id="checklist-titulo">Checklist de publicación</h2>
            <ul className={s.checklist}>
              {(checklistServidor ?? checklist).map((p) => (
                <li key={p.clave} data-ok={p.ok} data-bloquea={p.bloquea}>
                  <span aria-hidden="true">{p.ok ? "✓" : p.bloquea ? "✕" : "…"}</span>
                  <span>
                    {p.texto}
                    <span className="sr-only">{p.ok ? ": cumple" : p.bloquea ? ": falta" : ": pendiente, no bloquea"}</span>
                    {p.detalle ? <small>{p.detalle}</small> : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <PanelSeo
            campos={campos}
            cambiar={(k, v) => cambiar(k, v as Campos[typeof k])}
            reglas={reglasSeo}
            titular={campos.titular}
            bajada={campos.bajada}
            imagenUrl={campos.imagen?.url ?? null}
            url={`${opciones.sitio}${nota.rutaPublica ?? ""}`}
            nombreMedio={opciones.nombreMedio}
            soloLectura={soloLectura}
          />

          <section className={s.panel}>
            <h2>Clasificación</h2>
            <Campo etiqueta="Cobertura" id="f-cobertura">
              <select
                id="f-cobertura"
                className={estilos.entrada}
                value={campos.cobertura ?? ""}
                disabled={soloLectura}
                onChange={(e) => cambiar("cobertura", (e.target.value || null) as Campos["cobertura"])}
              >
                <option value="">Elige…</option>
                <option value="NACIONAL">● Nacional</option>
                <option value="TABASCO">◆ Tabasco</option>
              </select>
            </Campo>
            {campos.cobertura === "TABASCO" ? (
              <Campo etiqueta="Municipio (opcional)" id="f-municipio">
                <select
                  id="f-municipio"
                  className={estilos.entrada}
                  value={campos.municipioId ?? ""}
                  disabled={soloLectura}
                  onChange={(e) => cambiar("municipioId", e.target.value || null)}
                >
                  <option value="">Todo Tabasco</option>
                  {opciones.municipios.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : null}
            <Campo etiqueta="Sección" id="f-seccion">
              <select
                id="f-seccion"
                className={estilos.entrada}
                value={campos.seccionId ?? ""}
                disabled={soloLectura}
                onChange={(e) => cambiar("seccionId", e.target.value || null)}
              >
                <option value="">Elige…</option>
                {opciones.secciones.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nombre}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Tipo de contenido" id="f-tipo">
              <select
                id="f-tipo"
                className={estilos.entrada}
                value={campos.tipo ?? ""}
                disabled={soloLectura}
                onChange={(e) => cambiar("tipo", (e.target.value || null) as Campos["tipo"])}
              >
                <option value="">Elige…</option>
                <option value="INFORMACION">Información</option>
                <option value="ANALISIS">Análisis</option>
                <option value="OPINION">Opinión</option>
                <option value="VERIFICACION">Verificación</option>
              </select>
            </Campo>
          </section>

          <section className={s.panel}>
            <h2>Etiquetas</h2>
            <SelectorEtiquetas
              etiquetas={etiquetas}
              seleccionadas={campos.tagIds}
              alCambiar={(ids) => cambiar("tagIds", ids)}
              puedeCrear={permisos.crearEtiquetas}
              crear={crearEtiqueta}
              deshabilitado={soloLectura}
            />
            {permisos.crearEtiquetas ? (
              <p className={s.dato}>
                <Link href="/admin/etiquetas" className={s.enlaceTactil}>
                  Administrar etiquetas
                </Link>
              </p>
            ) : null}
          </section>

          <section className={s.panel}>
            <h2>Imagen principal</h2>
            {campos.imagen ? (
              <figure className={s.imagenPrincipal}>
                {/* eslint-disable-next-line @next/next/no-img-element -- variante propia */}
                {campos.imagen.url ? <img src={campos.imagen.url} alt={campos.imagen.alt} /> : null}
                <figcaption>
                  {campos.imagen.ancho} × {campos.imagen.alto} px
                  {campos.imagen.ancho < 1200 ? " · necesita al menos 1200 px de ancho para publicar" : ""}
                  {!soloLectura ? (
                    <>
                      {" · "}
                      <button type="button" className={estilos.botonTexto} onClick={() => cambiar("imagen", null)}>
                        Quitar
                      </button>
                    </>
                  ) : null}
                </figcaption>
              </figure>
            ) : soloLectura ? (
              <p className={s.dato}>Sin imagen.</p>
            ) : null}
            {!soloLectura ? (
              <ZonaSubida
                csrf={csrf}
                texto={campos.imagen ? "Arrastra otra foto para reemplazarla" : undefined}
                alSubir={(m) => {
                  setImagenes((l) => [m, ...l]);
                  cambiar("imagen", m);
                }}
              />
            ) : null}
            {campos.imagen && !soloLectura ? (
              <DatosImagen
                key={campos.imagen.id}
                csrf={csrf}
                imagen={campos.imagen}
                alCambiar={(m) => {
                  setCampos((c) => ({ ...c, imagen: m }));
                  setImagenes((l) => l.map((i) => (i.id === m.id ? m : i)));
                }}
              />
            ) : null}
            {campos.imagen && (campos.imagen.usosMes ?? 0) >= MAX_USOS_MES ? (
              <Aviso tipo="atencion">
                Esta foto ya es la principal de {campos.imagen.usosMes} notas este mes. Mejor usa otra (12.6).
              </Aviso>
            ) : null}
            {!soloLectura ? (
              <details className={s.recientes}>
                <summary>Cambiar imagen: fototeca, Commons o tarjeta</summary>
                <CambiarImagen
                  csrf={csrf}
                  tagIds={campos.tagIds}
                  titular={campos.titular}
                  cobertura={campos.cobertura}
                  elegidaId={campos.imagen?.id ?? null}
                  alElegir={(m) => {
                    setImagenes((l) => (l.some((x) => x.id === m.id) ? l : [m, ...l]));
                    cambiar("imagen", m);
                  }}
                />
              </details>
            ) : null}
          </section>
        </aside>
      </div>

      <DialogoBloque tipo={dialogo} imagenes={imagenes} alCerrar={() => setDialogo(null)} alConfirmar={insertarBloque} />
    </div>
  );
}
