"use client";

import { useId, useState, type ReactNode } from "react";
import { Boton, estilos } from "@/components/admin/ui";
import { BloqueInfografico } from "@/components/nota/BloquesInfograficos";
import {
  bloqueVacio,
  esquemaBloque,
  MAX_BLOQUES,
  NOMBRE_BLOQUE,
  TIPOS_BLOQUE,
  type TipoBloque,
} from "@/lib/notas/bloques";
import { MAPA_MUNICIPIOS } from "@/lib/municipios";
import s from "./editor.module.css";

/**
 * Bloques infográficos (SPEC 10.5) en el editor: agregar de la biblioteca fija, llenar los datos, ver la vista
 * previa en vivo, reordenar, cambiar de tipo o quitar. Cada número lleva su fuente.
 */

// Los bloques se editan como objetos sueltos: el esquema los valida y la vista previa solo aparece cuando están completos.
type Obj = Record<string, unknown>;
type Lista = Obj[];

const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const arr = (v: unknown): Lista => (Array.isArray(v) ? (v as Lista) : []);

function Texto({
  etiqueta,
  valor,
  alCambiar,
  max = 160,
  largo = false,
  ayuda,
  deshabilitado,
}: {
  etiqueta: string;
  valor: unknown;
  alCambiar: (v: string) => void;
  max?: number;
  largo?: boolean;
  ayuda?: string;
  deshabilitado?: boolean;
}) {
  const id = useId();
  return (
    <div className={s.campoBloque}>
      <label htmlFor={id}>{etiqueta}</label>
      {largo ? (
        <textarea id={id} className={estilos.entrada} value={str(valor)} maxLength={max} readOnly={deshabilitado} onChange={(e) => alCambiar(e.target.value)} />
      ) : (
        <input id={id} className={estilos.entrada} value={str(valor)} maxLength={max} readOnly={deshabilitado} onChange={(e) => alCambiar(e.target.value)} />
      )}
      {ayuda ? <small>{ayuda}</small> : null}
    </div>
  );
}

function Numero({
  etiqueta,
  valor,
  alCambiar,
  entero = false,
  deshabilitado,
}: {
  etiqueta: string;
  valor: unknown;
  alCambiar: (v: number) => void;
  entero?: boolean;
  deshabilitado?: boolean;
}) {
  const id = useId();
  return (
    <div className={s.campoBloque}>
      <label htmlFor={id}>{etiqueta}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step={entero ? 1 : "any"}
        min={0}
        className={estilos.entrada}
        value={num(valor)}
        readOnly={deshabilitado}
        onChange={(e) => alCambiar(entero ? Math.trunc(Number(e.target.value) || 0) : Number(e.target.value) || 0)}
      />
    </div>
  );
}

function Seleccion({
  etiqueta,
  valor,
  opciones,
  alCambiar,
  deshabilitado,
}: {
  etiqueta: string;
  valor: unknown;
  opciones: Array<[string, string]>;
  alCambiar: (v: string) => void;
  deshabilitado?: boolean;
}) {
  const id = useId();
  return (
    <div className={s.campoBloque}>
      <label htmlFor={id}>{etiqueta}</label>
      <select id={id} className={estilos.entrada} value={str(valor)} disabled={deshabilitado} onChange={(e) => alCambiar(e.target.value)}>
        {opciones.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Lista de filas con agregar y quitar, dentro de los límites del bloque. */
function Filas({
  titulo,
  filas,
  min,
  max,
  nueva,
  alCambiar,
  deshabilitado,
  render,
}: {
  titulo: string;
  filas: Lista;
  min: number;
  max: number;
  nueva: () => Obj;
  alCambiar: (f: Lista) => void;
  deshabilitado?: boolean;
  render: (f: Obj, cambiar: (k: string, v: unknown) => void, i: number) => ReactNode;
}) {
  return (
    <fieldset className={s.filasBloque}>
      <legend>{titulo}</legend>
      {filas.map((f, i) => (
        <div key={i} className={s.filaBloque}>
          <div className={s.camposFila}>{render(f, (k, v) => alCambiar(filas.map((x, j) => (j === i ? { ...x, [k]: v } : x))), i)}</div>
          {!deshabilitado && filas.length > min ? (
            <button type="button" className={estilos.botonTexto} onClick={() => alCambiar(filas.filter((_, j) => j !== i))}>
              Quitar
            </button>
          ) : null}
        </div>
      ))}
      {!deshabilitado && filas.length < max ? (
        <button type="button" className={estilos.botonTexto} onClick={() => alCambiar([...filas, nueva()])}>
          + Agregar
        </button>
      ) : null}
    </fieldset>
  );
}

function FormularioBloque({ b, alCambiar, deshabilitado }: { b: Obj; alCambiar: (b: Obj) => void; deshabilitado?: boolean }) {
  const set = (k: string, v: unknown) => alCambiar({ ...b, [k]: v });
  const d = deshabilitado;
  const titulo = (obligatorio: boolean) => (
    <Texto etiqueta={obligatorio ? "Título del bloque" : "Título (opcional)"} valor={b.titulo} max={120} alCambiar={(v) => set("titulo", v)} deshabilitado={d} />
  );
  const fuente = (opcional = false) => (
    <Texto etiqueta={opcional ? "Fuente (opcional)" : "Fuente"} valor={b.fuente} alCambiar={(v) => set("fuente", v)} ayuda="De dónde sale el dato." deshabilitado={d} />
  );
  switch (b.tipo as TipoBloque) {
    case "cifras":
      return (
        <>
          {titulo(false)}
          <Filas
            titulo="Cifras (de 2 a 4)"
            filas={arr(b.cifras)}
            min={2}
            max={4}
            nueva={() => ({ valor: 0, unidad: "", descripcion: "", comparacion: "", textoComparacion: "", fuente: "" })}
            alCambiar={(f) => set("cifras", f)}
            deshabilitado={d}
            render={(f, c) => (
              <>
                <Numero etiqueta="Número" valor={f.valor} alCambiar={(v) => c("valor", v)} deshabilitado={d} />
                <Texto etiqueta="Unidad" valor={f.unidad} max={20} alCambiar={(v) => c("unidad", v)} ayuda="mdp, %, votos…" deshabilitado={d} />
                <Texto etiqueta="Qué es" valor={f.descripcion} max={140} alCambiar={(v) => c("descripcion", v)} deshabilitado={d} />
                <Seleccion
                  etiqueta="Comparación"
                  valor={f.comparacion}
                  opciones={[
                    ["", "Sin comparación"],
                    ["sube", "▲ Sube"],
                    ["baja", "▼ Baja"],
                    ["igual", "= Igual"],
                  ]}
                  alCambiar={(v) => c("comparacion", v)}
                  deshabilitado={d}
                />
                {f.comparacion ? (
                  <Texto etiqueta="Contra qué" valor={f.textoComparacion} max={80} alCambiar={(v) => c("textoComparacion", v)} ayuda="Ej. vs. año anterior" deshabilitado={d} />
                ) : null}
                <Texto etiqueta="Fuente" valor={f.fuente} alCambiar={(v) => c("fuente", v)} deshabilitado={d} />
              </>
            )}
          />
        </>
      );
    case "comparativa":
      return (
        <>
          {titulo(true)}
          <Texto etiqueta="Unidad (la misma para todas las barras)" valor={b.unidad} max={20} alCambiar={(v) => set("unidad", v)} deshabilitado={d} />
          <label className={s.casillaBloque}>
            <input type="checkbox" checked={Boolean(b.partesDeUnTodo)} disabled={d} onChange={(e) => set("partesDeUnTodo", e.target.checked)} />
            Son partes de un total (si la unidad es %, deben sumar 100)
          </label>
          <Filas
            titulo="Barras (de 2 a 6; siempre empiezan en cero)"
            filas={arr(b.barras)}
            min={2}
            max={6}
            nueva={() => ({ etiqueta: "", valor: 0 })}
            alCambiar={(f) => set("barras", f)}
            deshabilitado={d}
            render={(f, c) => (
              <>
                <Texto etiqueta="Etiqueta" valor={f.etiqueta} max={60} alCambiar={(v) => c("etiqueta", v)} deshabilitado={d} />
                <Numero etiqueta="Valor" valor={f.valor} alCambiar={(v) => c("valor", v)} deshabilitado={d} />
              </>
            )}
          />
          {fuente()}
        </>
      );
    case "votacion":
      return (
        <>
          <Texto etiqueta="Qué se votó" valor={b.titulo} max={120} alCambiar={(v) => set("titulo", v)} ayuda="Ej. Votación en comisión" deshabilitado={d} />
          <div className={s.camposFila}>
            <Numero etiqueta="A favor" entero valor={b.aFavor} alCambiar={(v) => set("aFavor", v)} deshabilitado={d} />
            <Numero etiqueta="En contra" entero valor={b.enContra} alCambiar={(v) => set("enContra", v)} deshabilitado={d} />
            <Numero etiqueta="Abstenciones" entero valor={b.abstenciones} alCambiar={(v) => set("abstenciones", v)} deshabilitado={d} />
            <Numero etiqueta="Ausentes" entero valor={b.ausentes} alCambiar={(v) => set("ausentes", v)} deshabilitado={d} />
          </div>
          <Filas
            titulo="Desglose por partido (opcional; debe sumar los totales)"
            filas={arr(b.partidos)}
            min={0}
            max={12}
            nueva={() => ({ partido: "", color: "", aFavor: 0, enContra: 0, abstenciones: 0 })}
            alCambiar={(f) => set("partidos", f)}
            deshabilitado={d}
            render={(f, c) => (
              <>
                <Texto etiqueta="Partido" valor={f.partido} max={40} alCambiar={(v) => c("partido", v)} deshabilitado={d} />
                <Texto etiqueta="Color oficial" valor={f.color} max={7} alCambiar={(v) => c("color", v)} ayuda="#RRGGBB" deshabilitado={d} />
                <Numero etiqueta="A favor" entero valor={f.aFavor} alCambiar={(v) => c("aFavor", v)} deshabilitado={d} />
                <Numero etiqueta="En contra" entero valor={f.enContra} alCambiar={(v) => c("enContra", v)} deshabilitado={d} />
                <Numero etiqueta="Abstención" entero valor={f.abstenciones} alCambiar={(v) => c("abstenciones", v)} deshabilitado={d} />
              </>
            )}
          />
          {fuente()}
        </>
      );
    case "lineaTiempo":
      return (
        <>
          {titulo(false)}
          <Filas
            titulo="Hitos (de 3 a 6)"
            filas={arr(b.hitos)}
            min={3}
            max={6}
            nueva={() => ({ fecha: "", texto: "", enlace: "" })}
            alCambiar={(f) => set("hitos", f)}
            deshabilitado={d}
            render={(f, c) => (
              <>
                <FechaCampo valor={f.fecha} alCambiar={(v) => c("fecha", v)} deshabilitado={d} />
                <Texto etiqueta="Qué pasó" valor={f.texto} max={140} alCambiar={(v) => c("texto", v)} deshabilitado={d} />
                <Texto
                  etiqueta="Nota de Vertex (opcional)"
                  valor={f.enlace}
                  max={200}
                  alCambiar={(v) => c("enlace", v)}
                  ayuda="Dirección de una nota del portal, como /congresos/nombre-de-la-nota"
                  deshabilitado={d}
                />
              </>
            )}
          />
        </>
      );
    case "quienDijo":
      return (
        <>
          {titulo(false)}
          <Filas
            titulo="Citas textuales (de 2 a 4, máximo 25 palabras cada una)"
            filas={arr(b.citas)}
            min={2}
            max={4}
            nueva={() => ({ texto: "", nombre: "", cargo: "", postura: "otra", fuente: "" })}
            alCambiar={(f) => set("citas", f)}
            deshabilitado={d}
            render={(f, c) => (
              <>
                <Texto etiqueta="Cita (sin comillas)" valor={f.texto} max={220} largo alCambiar={(v) => c("texto", v)} deshabilitado={d} />
                <Texto etiqueta="Quién" valor={f.nombre} max={80} alCambiar={(v) => c("nombre", v)} deshabilitado={d} />
                <Texto etiqueta="Cargo" valor={f.cargo} max={120} alCambiar={(v) => c("cargo", v)} deshabilitado={d} />
                <Seleccion
                  etiqueta="Postura"
                  valor={f.postura}
                  opciones={[
                    ["otra", "Sin postura marcada"],
                    ["a_favor", "A favor"],
                    ["en_contra", "En contra"],
                  ]}
                  alCambiar={(v) => c("postura", v)}
                  deshabilitado={d}
                />
                <Texto etiqueta="Fuente" valor={f.fuente} alCambiar={(v) => c("fuente", v)} deshabilitado={d} />
              </>
            )}
          />
        </>
      );
    case "mapa": {
      const elegidos = arr(b.municipios);
      const porSlug = new Map(elegidos.map((m) => [str(m.slug), m]));
      return (
        <>
          {titulo(true)}
          <fieldset className={s.filasBloque}>
            <legend>Municipios afectados (y un dato opcional para cada uno)</legend>
            <div className={s.municipiosBloque}>
              {MAPA_MUNICIPIOS.map((m) => {
                const sel = porSlug.get(m.slug);
                return (
                  <div key={m.slug} className={s.municipioBloque}>
                    <label className={s.casillaBloque}>
                      <input
                        type="checkbox"
                        checked={Boolean(sel)}
                        disabled={d}
                        onChange={(e) =>
                          set(
                            "municipios",
                            e.target.checked ? [...elegidos, { slug: m.slug, dato: "" }] : elegidos.filter((x) => x.slug !== m.slug),
                          )
                        }
                      />
                      {m.nombre}
                    </label>
                    {sel ? (
                      <Texto
                        etiqueta={`Dato de ${m.nombre}`}
                        valor={sel.dato}
                        max={60}
                        alCambiar={(v) => set("municipios", elegidos.map((x) => (x.slug === m.slug ? { ...x, dato: v } : x)))}
                        deshabilitado={d}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
          {fuente(true)}
        </>
      );
    }
    case "antesDespues":
      return (
        <>
          {titulo(true)}
          <Filas
            titulo="Filas"
            filas={arr(b.filas)}
            min={1}
            max={8}
            nueva={() => ({ concepto: "", antes: "", ahora: "" })}
            alCambiar={(f) => set("filas", f)}
            deshabilitado={d}
            render={(f, c) => (
              <>
                <Texto etiqueta="Concepto" valor={f.concepto} max={80} alCambiar={(v) => c("concepto", v)} deshabilitado={d} />
                <Texto etiqueta="Antes" valor={f.antes} alCambiar={(v) => c("antes", v)} deshabilitado={d} />
                <Texto etiqueta="Ahora" valor={f.ahora} alCambiar={(v) => c("ahora", v)} deshabilitado={d} />
              </>
            )}
          />
          {fuente(true)}
        </>
      );
    case "proceso": {
      const etapas = Array.isArray(b.etapas) ? (b.etapas as unknown[]).map(str) : [];
      return (
        <>
          {titulo(true)}
          <Filas
            titulo="Etapas (de 2 a 8, en orden)"
            filas={etapas.map((e) => ({ e }))}
            min={2}
            max={8}
            nueva={() => ({ e: "" })}
            alCambiar={(f) => alCambiar({ ...b, etapas: f.map((x) => str(x.e)), actual: Math.min(num(b.actual), Math.max(0, f.length - 1)) })}
            deshabilitado={d}
            render={(f, c, i) => <Texto etiqueta={`Etapa ${i + 1}`} valor={f.e} max={80} alCambiar={(v) => c("e", v)} deshabilitado={d} />}
          />
          <Seleccion
            etiqueta="Etapa actual"
            valor={String(num(b.actual))}
            opciones={etapas.map((e, i) => [String(i), e || `Etapa ${i + 1}`])}
            alCambiar={(v) => set("actual", Number(v))}
            deshabilitado={d}
          />
        </>
      );
    }
    case "puntosClave": {
      const puntos = Array.isArray(b.puntos) ? (b.puntos as unknown[]).map(str) : [];
      return (
        <>
          {titulo(false)}
          <Filas
            titulo="Puntos (de 3 a 5)"
            filas={puntos.map((p) => ({ p }))}
            min={3}
            max={5}
            nueva={() => ({ p: "" })}
            alCambiar={(f) => set("puntos", f.map((x) => str(x.p)))}
            deshabilitado={d}
            render={(f, c, i) => <Texto etiqueta={`Punto ${i + 1}`} valor={f.p} alCambiar={(v) => c("p", v)} deshabilitado={d} />}
          />
        </>
      );
    }
    default:
      return null;
  }
}

function FechaCampo({ valor, alCambiar, deshabilitado }: { valor: unknown; alCambiar: (v: string) => void; deshabilitado?: boolean }) {
  const id = useId();
  return (
    <div className={s.campoBloque}>
      <label htmlFor={id}>Fecha</label>
      <input id={id} type="date" className={estilos.entrada} value={str(valor)} readOnly={deshabilitado} onChange={(e) => alCambiar(e.target.value)} />
    </div>
  );
}

export function EditorBloques({
  bloques,
  alCambiar,
  deshabilitado,
}: {
  bloques: unknown[];
  alCambiar: (b: unknown[]) => void;
  deshabilitado?: boolean;
}) {
  const [nuevo, setNuevo] = useState<TipoBloque>("cifras");
  const lista = bloques as Lista;
  const mover = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= lista.length) return;
    const copia = [...lista];
    [copia[i], copia[j]] = [copia[j]!, copia[i]!];
    alCambiar(copia);
  };
  const idNuevo = useId();
  return (
    <section className={s.bloquesEditor} aria-labelledby="bloques-titulo">
      <h2 id="bloques-titulo">Bloques infográficos</h2>
      <p className={s.ayudaSeccion}>
        Van después de La lectura de Vertex y antes del texto. De 1 a {MAX_BLOQUES}; las notas de Información necesitan al menos uno.
        Cada número y cita lleva su fuente.
      </p>
      {lista.map((b, i) => {
        const r = esquemaBloque.safeParse(b);
        return (
          <div key={i} className={s.bloqueEditor}>
            <div className={s.cabeceraBloque}>
              <strong>
                {i + 1}. {NOMBRE_BLOQUE[b.tipo as TipoBloque] ?? "Bloque"}
              </strong>
              {!deshabilitado ? (
                <span className={s.accionesBloque}>
                  <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir el bloque ${i + 1}`}>
                    ↑
                  </button>
                  <button type="button" onClick={() => mover(i, 1)} disabled={i === lista.length - 1} aria-label={`Bajar el bloque ${i + 1}`}>
                    ↓
                  </button>
                  <label className="sr-only" htmlFor={`cambiar-${i}`}>
                    Cambiar el tipo del bloque {i + 1}
                  </label>
                  <select
                    id={`cambiar-${i}`}
                    className={s.selectPequeno}
                    value={String(b.tipo)}
                    onChange={(e) => alCambiar(lista.map((x, j) => (j === i ? (bloqueVacio(e.target.value as TipoBloque) as Obj) : x)))}
                  >
                    {TIPOS_BLOQUE.map((t) => (
                      <option key={t} value={t}>
                        {NOMBRE_BLOQUE[t]}
                      </option>
                    ))}
                  </select>
                  <button type="button" className={s.quitarBloque} onClick={() => alCambiar(lista.filter((_, j) => j !== i))}>
                    Quitar bloque
                  </button>
                </span>
              ) : null}
            </div>
            <div className={s.cuerpoBloque}>
              <div className={s.formBloque}>
                <FormularioBloque b={b} alCambiar={(nb) => alCambiar(lista.map((x, j) => (j === i ? nb : x)))} deshabilitado={deshabilitado} />
              </div>
              <div className={s.previaBloque} aria-label={`Vista previa del bloque ${i + 1}`}>
                {r.success ? (
                  <BloqueInfografico bloque={r.data} />
                ) : (
                  <p className={s.errorBloque} role="status">
                    Falta: {r.error.issues[0]?.message}
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })}
      {!deshabilitado && lista.length < MAX_BLOQUES ? (
        <div className={s.agregarBloque}>
          <label htmlFor={idNuevo}>Agregar bloque</label>
          <select id={idNuevo} className={estilos.entrada} value={nuevo} onChange={(e) => setNuevo(e.target.value as TipoBloque)}>
            {TIPOS_BLOQUE.map((t) => (
              <option key={t} value={t}>
                {NOMBRE_BLOQUE[t]}
              </option>
            ))}
          </select>
          <Boton type="button" variante="secundario" onClick={() => alCambiar([...lista, bloqueVacio(nuevo) as Obj])}>
            Agregar
          </Boton>
        </div>
      ) : null}
    </section>
  );
}
