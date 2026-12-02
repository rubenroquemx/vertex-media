import type { Bloque } from "@/lib/notas/bloques";
import { formatearNumero, NOMBRE_BLOQUE, porcentajeDeBarra } from "@/lib/notas/bloques";
import { NOMBRE_MUNICIPIO } from "@/lib/municipios";
import { MapaTabasco } from "@/components/portal/MapaTabasco";
import { BarraApilada, BarraSimple, CuadroColor } from "./Barras";
import s from "./bloques.module.css";

/**
 * Bloques infográficos (SPEC 10.5): HTML y SVG con texto real, nunca imágenes; cada gráfico lleva su tabla de
 * datos para lectores de pantalla. Sin librerías de gráficas. Se usa en el portal y en la vista previa del editor.
 */

const FECHA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fecha = (iso: string) => FECHA.format(new Date(`${iso}T12:00:00Z`));

function Encabezado({ b, titulo }: { b: Bloque; titulo?: string }) {
  return <h2 className={s.titulo}>{titulo?.trim() || NOMBRE_BLOQUE[b.tipo]}</h2>;
}

function Fuente({ texto }: { texto?: string }) {
  return texto?.trim() ? <p className={s.fuente}>Fuente: {texto}</p> : null;
}

const FLECHA = { sube: "▲", baja: "▼", igual: "=" } as const;

function Cifras({ b }: { b: Extract<Bloque, { tipo: "cifras" }> }) {
  return (
    <>
      <Encabezado b={b} titulo={b.titulo} />
      <ul className={s.cifras}>
        {b.cifras.map((c, i) => (
          <li key={i}>
            <span className={s.numero}>
              {formatearNumero(c.valor)}
              {c.unidad ? <span className={s.unidad}> {c.unidad}</span> : null}
            </span>
            <span className={s.descripcion}>{c.descripcion}</span>
            {c.comparacion ? (
              <span className={s.comparacion}>
                <span aria-hidden="true">{FLECHA[c.comparacion]} </span>
                {c.textoComparacion || (c.comparacion === "sube" ? "Sube" : c.comparacion === "baja" ? "Baja" : "Sin cambio")}
              </span>
            ) : null}
            <span className={s.fuenteCifra}>Fuente: {c.fuente}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Comparativa({ b }: { b: Extract<Bloque, { tipo: "comparativa" }> }) {
  const max = Math.max(...b.barras.map((x) => x.valor), 0);
  const u = b.unidad ? ` ${b.unidad}` : "";
  return (
    <>
      <Encabezado b={b} titulo={b.titulo} />
      <ul className={s.barras} aria-hidden="true">
        {b.barras.map((x, i) => (
          <li key={i}>
            <span className={s.etiquetaBarra}>{x.etiqueta}</span>
            <BarraSimple className={s.pista} claseRelleno={s.relleno} porcentaje={porcentajeDeBarra(x.valor, max)} />
            <span className={s.valorBarra}>
              {formatearNumero(x.valor)}
              {u}
            </span>
          </li>
        ))}
      </ul>
      <table className="sr-only">
        <caption>{b.titulo}</caption>
        <tbody>
          {b.barras.map((x, i) => (
            <tr key={i}>
              <th scope="row">{x.etiqueta}</th>
              <td>
                {formatearNumero(x.valor)}
                {u}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Fuente texto={b.fuente} />
    </>
  );
}

function Votacion({ b }: { b: Extract<Bloque, { tipo: "votacion" }> }) {
  const total = b.aFavor + b.enContra + b.abstenciones;
  const partes = [
    { clave: "favor", texto: "a favor", n: b.aFavor, clase: s.vFavor },
    { clave: "contra", texto: "en contra", n: b.enContra, clase: s.vContra },
    { clave: "abst", texto: b.abstenciones === 1 ? "abstención" : "abstenciones", n: b.abstenciones, clase: s.vAbstencion },
  ];
  return (
    <>
      <Encabezado b={b} titulo={b.titulo} />
      <p className={s.resumenVotos}>
        {partes.map((p, i) => (
          <span key={p.clave}>
            {i > 0 ? " · " : ""}
            <span className={`${s.marca} ${p.clase}`} aria-hidden="true" />
            <strong>{p.n}</strong> {p.texto}
          </span>
        ))}
        {b.ausentes ? <span> · {b.ausentes} ausentes</span> : null}
      </p>
      <BarraApilada className={s.barraVotos} partes={partes.map((p) => ({ valor: p.n, clase: p.clase }))} />
      {b.partidos.length ? (
        <details className={s.desglose}>
          <summary>Desglose por partido</summary>
          <table>
            <caption className="sr-only">Votos por partido</caption>
            <thead>
              <tr>
                <th scope="col">Partido</th>
                <th scope="col">A favor</th>
                <th scope="col">En contra</th>
                <th scope="col">Abstención</th>
              </tr>
            </thead>
            <tbody>
              {b.partidos.map((p, i) => (
                <tr key={i}>
                  <th scope="row">
                    {/* Colores de partido solo aquí y siempre junto al nombre (SPEC 11). */}
                    {p.color ? <CuadroColor className={s.colorPartido} color={p.color} /> : null}
                    {p.partido}
                  </th>
                  <td>{p.aFavor}</td>
                  <td>{p.enContra}</td>
                  <td>{p.abstenciones}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : null}
      <span className="sr-only">Total de votos emitidos: {total}.</span>
      <Fuente texto={b.fuente} />
    </>
  );
}

function LineaTiempo({ b }: { b: Extract<Bloque, { tipo: "lineaTiempo" }> }) {
  const hitos = [...b.hitos].sort((x, y) => x.fecha.localeCompare(y.fecha));
  return (
    <>
      <Encabezado b={b} titulo={b.titulo || "Cómo llegamos aquí"} />
      <ol className={s.linea}>
        {hitos.map((h, i) => (
          <li key={i}>
            <time dateTime={h.fecha}>{fecha(h.fecha)}</time>
            <span>{h.enlace ? <a href={h.enlace}>{h.texto}</a> : h.texto}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

const POSTURA = { a_favor: "A favor", en_contra: "En contra", otra: "" } as const;

function QuienDijo({ b }: { b: Extract<Bloque, { tipo: "quienDijo" }> }) {
  return (
    <>
      <Encabezado b={b} titulo={b.titulo} />
      <div className={s.citas}>
        {b.citas.map((c, i) => (
          <figure key={i} className={s.cita}>
            {POSTURA[c.postura] ? <span className={s.postura}>{POSTURA[c.postura]}</span> : null}
            <blockquote>“{c.texto}”</blockquote>
            <figcaption>
              <strong>{c.nombre}</strong> · {c.cargo} · <span className={s.fuenteCita}>Fuente: {c.fuente}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}

function Mapa({ b }: { b: Extract<Bloque, { tipo: "mapa" }> }) {
  const resaltados = Object.fromEntries(b.municipios.map((m) => [m.slug, m.dato]));
  return (
    <>
      <Encabezado b={b} titulo={b.titulo} />
      <MapaTabasco titulo={`Mapa esquemático de Tabasco: ${b.titulo}`} resaltados={resaltados} />
      <ul className={s.listaMapa}>
        {b.municipios.map((m) => (
          <li key={m.slug}>
            <strong>{NOMBRE_MUNICIPIO[m.slug] ?? m.slug}</strong>
            {m.dato ? `: ${m.dato}` : ""}
          </li>
        ))}
      </ul>
      <Fuente texto={b.fuente} />
    </>
  );
}

function AntesDespues({ b }: { b: Extract<Bloque, { tipo: "antesDespues" }> }) {
  return (
    <>
      <Encabezado b={b} titulo={b.titulo} />
      <table className={s.antesDespues}>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Concepto</span>
            </th>
            <th scope="col">Antes</th>
            <th scope="col">Ahora</th>
          </tr>
        </thead>
        <tbody>
          {b.filas.map((f, i) => (
            <tr key={i}>
              <th scope="row">{f.concepto}</th>
              <td>{f.antes}</td>
              <td>{f.ahora}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Fuente texto={b.fuente} />
    </>
  );
}

function Proceso({ b }: { b: Extract<Bloque, { tipo: "proceso" }> }) {
  return (
    <>
      <Encabezado b={b} titulo={b.titulo} />
      <ol className={s.proceso}>
        {b.etapas.map((e, i) => {
          const estado = i < b.actual ? "hecha" : i === b.actual ? "actual" : "pendiente";
          return (
            <li key={i} data-estado={estado} aria-current={estado === "actual" ? "step" : undefined}>
              <span className={s.paso} aria-hidden="true">
                {estado === "hecha" ? "✓" : estado === "actual" ? "●" : "○"}
              </span>
              <span>
                {e}
                <span className="sr-only">
                  {estado === "hecha" ? " (completada)" : estado === "actual" ? " (etapa actual)" : " (pendiente)"}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function PuntosClave({ b }: { b: Extract<Bloque, { tipo: "puntosClave" }> }) {
  return (
    <>
      <Encabezado b={b} titulo={b.titulo} />
      <ul className={s.puntos}>
        {b.puntos.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </ul>
    </>
  );
}

export function BloqueInfografico({ bloque }: { bloque: Bloque }) {
  const contenido = (() => {
    switch (bloque.tipo) {
      case "cifras":
        return <Cifras b={bloque} />;
      case "comparativa":
        return <Comparativa b={bloque} />;
      case "votacion":
        return <Votacion b={bloque} />;
      case "lineaTiempo":
        return <LineaTiempo b={bloque} />;
      case "quienDijo":
        return <QuienDijo b={bloque} />;
      case "mapa":
        return <Mapa b={bloque} />;
      case "antesDespues":
        return <AntesDespues b={bloque} />;
      case "proceso":
        return <Proceso b={bloque} />;
      case "puntosClave":
        return <PuntosClave b={bloque} />;
    }
  })();
  return (
    <section className={s.bloque} data-tipo={bloque.tipo}>
      {contenido}
    </section>
  );
}

export function BloquesInfograficos({ bloques }: { bloques: Bloque[] }) {
  if (!bloques.length) return null;
  return (
    <div className={s.bloques}>
      {bloques.map((b, i) => (
        <BloqueInfografico key={i} bloque={b} />
      ))}
    </div>
  );
}
