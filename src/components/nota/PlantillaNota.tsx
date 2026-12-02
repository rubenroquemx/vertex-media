import Link from "next/link";
import type { NodoTipTap } from "@/lib/notas/documento";
import type { Bloque } from "@/lib/notas/bloques";
import type { ImagenPublica } from "@/lib/imagenes";
import { formatearFechaHora } from "@/lib/fechas";
import { EtiquetaBreve, EtiquetaCobertura, EtiquetaTipo, type TipoNota } from "@/components/portal/Etiquetas";
import { Imagen } from "@/components/portal/Imagen";
import { TarjetaNota } from "@/components/portal/TarjetaNota";
import type { Tarjeta } from "@/server/portal/tarjetas";
import { BloquesInfograficos } from "./BloquesInfograficos";
import { CuerpoNota, type TerminoCuerpo } from "./CuerpoNota";
import { LecturaVertex, type DatosLectura } from "./LecturaVertex";
import { BarraLectura } from "./cliente/BarraLectura";
import { HerramientasNota } from "./cliente/HerramientasNota";
import { PreguntaRapida, TeFueUtil } from "./cliente/Interacciones";
import { EnlaceMedido } from "./cliente/EnlaceMedido";
import { FormBoletin } from "@/components/portal/boletin/FormBoletin";
import { AvisoDatosVertex, EspacioPublicidad } from "@/components/portal/publicidad/EspacioPublicidad";
import { anunciosPara, elegirAviso, espaciosEnTexto, type AvisoVertex } from "@/lib/publicidad";
import { contarParrafos } from "@/lib/notas/documento";
import type { AnuncioPublico } from "@/server/portal/anuncios";
import s from "./nota.module.css";

/**
 * Plantilla de nota del lienzo v2 (SPEC 10), en este orden: barra fija con progreso y ajustes → ruta →
 * etiquetas → titular → bajada → firma y horas ("Ver cambios") → Escuchar/Guardar/Compartir → imagen →
 * La lectura de Vertex → bloques infográficos → texto (contexto tras el 3.er párrafo) → fuentes y método →
 * pregunta rápida → ¿Te fue útil? → seguir temas → sigue leyendo → siguiente nota.
 * El texto completo siempre va en el HTML (10.1: nada de "Continuar leyendo").
 */

export interface DatosPlantilla {
  id: string;
  ruta: string | null;
  titular: string;
  bajada: string | null;
  cuerpo: NodoTipTap;
  cobertura: "NACIONAL" | "TABASCO" | null;
  tipo: TipoNota | null;
  esBreve: boolean;
  seccion: { nombre: string; slug: string } | null;
  municipio: { nombre: string; slug: string } | null;
  autor: { nombre: string; slug: string; cargo: string | null; foto: ImagenPublica | null };
  editor: string | null;
  publicadaEn: string | null;
  actualizadaEn: string | null;
  tiempoLectura: number;
  iaUsada: boolean;
  imagen: ImagenPublica | null;
  imagenSocial: ImagenPublica | null;
  /** Imagen principal en 16:9, 4:3 y 1:1 para el NewsArticle (12.6). */
  imagenesSchema?: string[];
  lectura: DatosLectura;
  bloques: Bloque[];
  fuentes: Array<{ medio: string; url: string; queDatoAporta: string | null }>;
  metodo: string | null;
  etiquetas: Array<{
    id: string;
    nombre: string;
    slug: string;
    tipo: "TEMA" | "PERSONA" | "INSTITUCION" | "MUNICIPIO";
    descripcion: string | null;
    cargo: string | null;
    foto: ImagenPublica | null;
  }>;
  pregunta: { id: string; pregunta: string; opciones: string[] } | null;
  correcciones: Array<{ fecha: string; texto: string }>;
  /** SEO (12.2): vacíos = se usan el titular y la bajada. */
  seo?: { titulo: string | null; descripcion: string | null; socialTitulo: string | null; socialDescripcion: string | null; palabras: string[] };
}

export interface ExtrasNota {
  contexto: Tarjeta | null;
  lineaTiempo: Tarjeta[];
  siguiente: Tarjeta | null;
  sigueLeyendo: Array<{ porque: string; nota: Tarjeta }>;
  masLeidas: Tarjeta[];
  glosario: Array<{ termino: string; definicion: string; enlace: string | null }>;
  /** Publicidad vigente (10.6) y avisos Vertex (10.7). */
  anuncios?: AnuncioPublico[];
  avisos?: AvisoVertex[];
  adsense?: string;
}

const fecha = (iso: string) => formatearFechaHora(new Date(iso));

function terminosDe(n: DatosPlantilla, glosario: ExtrasNota["glosario"]): TerminoCuerpo[] {
  const fichas: TerminoCuerpo[] = n.etiquetas
    .filter((t) => t.tipo === "PERSONA")
    .map((t) => ({
      texto: t.nombre,
      tipo: "ficha",
      titulo: t.nombre,
      subtitulo: t.cargo,
      descripcion: t.descripcion,
      enlace: `/tema/${t.slug}`,
      textoEnlace: "Ver ficha y notas",
    }));
  const definiciones: TerminoCuerpo[] = glosario.map((g) => ({
    texto: g.termino,
    tipo: "glosario",
    titulo: g.termino,
    descripcion: g.definicion,
    enlace: g.enlace,
    textoEnlace: "Saber más",
  }));
  return [...fichas, ...definiciones];
}

export function PlantillaNota({ n, extras, vistaPrevia = false }: { n: DatosPlantilla; extras?: ExtrasNota; vistaPrevia?: boolean }) {
  const interactiva = !vistaPrevia && Boolean(n.ruta);
  const temas = n.etiquetas.filter((t) => t.tipo !== "MUNICIPIO");
  const temaPrincipal = temas[0] ?? null;
  const contexto = extras?.contexto;
  const anuncios = extras?.anuncios ?? [];
  const ctxAnuncio = { cobertura: n.cobertura, seccion: n.seccion?.slug ?? null };
  const espacio = (e: Parameters<typeof EspacioPublicidad>[0]["espacio"]) =>
    interactiva ? <EspacioPublicidad anuncios={anuncios} espacio={e} contexto={ctxAnuncio} adsense={extras?.adsense} /> : null;
  const enTexto = espaciosEnTexto(contarParrafos(n.cuerpo), n.esBreve);
  const aviso =
    interactiva && extras?.avisos
      ? elegirAviso(extras.avisos, {
          tipo: n.tipo,
          etiquetas: n.etiquetas.map((t) => t.slug),
          municipio: n.municipio?.slug ?? null,
          seccion: n.seccion?.slug ?? null,
        })
      : null;
  const cobertura = n.cobertura === "TABASCO" ? { texto: "Tabasco", ruta: "/tabasco" } : n.cobertura === "NACIONAL" ? { texto: "Nacional", ruta: "/nacional" } : null;

  return (
    <div className={s.pagina}>
      <BarraLectura
        id={interactiva ? n.id : null}
        titular={n.titular}
        cobertura={n.cobertura}
        temaPrincipal={temaPrincipal ? { nombre: temaPrincipal.nombre, slug: temaPrincipal.slug } : null}
      />
      <article className={s.nota} data-nota>
        <nav aria-label="Ruta de navegación" className={s.ruta}>
          <ol>
            <li>
              <Link href="/">Inicio</Link>
            </li>
            {cobertura ? (
              <li>
                <a href={cobertura.ruta}>{cobertura.texto}</a>
              </li>
            ) : null}
            {n.municipio ? (
              <li>
                <a href={`/tabasco/${n.municipio.slug}`}>{n.municipio.nombre}</a>
              </li>
            ) : null}
            {n.seccion ? (
              <li>
                <a href={`/${n.seccion.slug}`}>{n.seccion.nombre}</a>
              </li>
            ) : null}
          </ol>
        </nav>

        <div className={s.etiquetas}>
          <EtiquetaCobertura cobertura={n.cobertura} municipio={n.municipio?.nombre} />
          <EtiquetaTipo tipo={n.tipo} />
          {n.esBreve ? <EtiquetaBreve /> : null}
        </div>
        <h1 className={s.titular}>{n.titular}</h1>
        {n.bajada ? <p className={s.bajada}>{n.bajada}</p> : null}

        <div className={s.firma}>
          {n.autor.foto ? <Imagen img={n.autor.foto} tamanos="44px" className={s.fotoAutor} /> : null}
          <p className={s.meta}>
            Por{" "}
            <a href={`/autor/${n.autor.slug}`} rel="author">
              {n.autor.nombre}
            </a>
            {n.autor.cargo ? `, ${n.autor.cargo}` : ""}
            <br />
            {n.publicadaEn ? (
              <>
                Publicado <time dateTime={n.publicadaEn}>{fecha(n.publicadaEn)}</time>
              </>
            ) : (
              "Sin publicar"
            )}
            {n.actualizadaEn ? (
              <>
                {" · "}Actualizado <time dateTime={n.actualizadaEn}>{fecha(n.actualizadaEn)}</time>
                {n.correcciones.length ? (
                  <>
                    {" ("}
                    <a href="#cambios">ver cambios</a>
                    {")"}
                  </>
                ) : null}
              </>
            ) : null}
            {" · "}
            {n.tiempoLectura} min de lectura
          </p>
        </div>

        <HerramientasNota id={interactiva ? n.id : null} ruta={n.ruta} titular={n.titular} minutos={n.tiempoLectura} />

        {n.imagen ? (
          <figure className={s.principal}>
            <Imagen img={n.imagen} tamanos="(max-width: 767px) 100vw, 760px" principal />
            <figcaption>
              {n.imagen.pie} <span className={s.credito}>{n.imagen.credito}</span>
            </figcaption>
          </figure>
        ) : null}

        <LecturaVertex d={n.lectura} />
        <BloquesInfograficos bloques={n.bloques} />
        {aviso ? <AvisoDatosVertex aviso={aviso} nota={n.id} seccion={n.seccion?.slug ?? null} /> : null}

        <CuerpoNota
          doc={n.cuerpo}
          nota={interactiva ? n.id : null}
          terminos={terminosDe(n, extras?.glosario ?? [])}
          insertos={{
            // Tras el 3.er párrafo: el enlace de contexto (10.1) y el primer espacio de publicidad (10.6).
            3: (
              <>
                {contexto ? (
                  <aside className={s.contextoRelacionado} aria-label="Contexto">
                    <span>Para entender</span>
                    <EnlaceMedido href={contexto.ruta} punto="contexto" nota={n.id}>
                      {contexto.titular}
                    </EnlaceMedido>
                  </aside>
                ) : null}
                {enTexto.some((x) => x.espacio === "nota-cuerpo-1") ? espacio("nota-cuerpo-1") : null}
              </>
            ),
            7: enTexto.some((x) => x.espacio === "nota-cuerpo-2") ? espacio("nota-cuerpo-2") : null,
          }}
        />

        {n.iaUsada ? (
          <p className={s.transparencia}>
            Esta nota se redactó con apoyo de inteligencia artificial y fue revisada y editada por {n.editor ?? n.autor.nombre}.
          </p>
        ) : null}

        {n.correcciones.length > 0 ? (
          <details className={s.correcciones} id="cambios">
            <summary>Ver cambios ({n.correcciones.length})</summary>
            <ul>
              {n.correcciones.map((c, i) => (
                <li key={i}>
                  <time dateTime={c.fecha}>{fecha(c.fecha)}</time>: {c.texto}
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        {n.fuentes.length || n.metodo ? (
          <section className={s.fuentes} aria-labelledby="fuentes-titulo">
            <h2 id="fuentes-titulo">Fuentes</h2>
            {n.fuentes.length ? (
              <ul>
                {n.fuentes.map((f, i) => (
                  <li key={i}>
                    <a href={f.url} rel="noopener nofollow" target="_blank">
                      {f.medio}
                    </a>
                    {f.queDatoAporta ? `: ${f.queDatoAporta}` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
            {n.metodo ? (
              <details>
                <summary>Cómo hicimos esta nota</summary>
                <p>{n.metodo}</p>
              </details>
            ) : null}
          </section>
        ) : null}

        {interactiva && n.pregunta ? <PreguntaRapida {...n.pregunta} nota={n.id} /> : null}
        {interactiva ? <TeFueUtil nota={n.id} /> : null}

        {temas.length ? (
          <section className={s.seguir} aria-labelledby="seguir-titulo">
            <h2 id="seguir-titulo">Sigue estos temas</h2>
            <ul>
              {temas.map((t) => (
                <li key={t.id}>
                  <EnlaceMedido href={`/tema/${t.slug}`} punto="seguir" nota={n.id}>
                    + {t.nombre}
                  </EnlaceMedido>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {interactiva ? <FormBoletin /> : null}
        {espacio("nota-final")}

        {extras?.sigueLeyendo.length ? (
          <section className={s.sigueLeyendo} aria-labelledby="sigue-titulo">
            <h2 id="sigue-titulo">Sigue leyendo</h2>
            <div className={s.rejillaSigue}>
              {extras.sigueLeyendo.map(({ porque, nota }) => (
                <TarjetaNota key={nota.id} n={nota} variante="compacta" antetitulo={porque} medir={{ punto: "sigue_leyendo", nota: n.id }} />
              ))}
            </div>
          </section>
        ) : null}

        {extras?.siguiente ? (
          <aside className={s.siguiente} aria-label="Siguiente nota">
            <span>Siguiente nota</span>
            <strong>{extras.siguiente.titular}</strong>
            <EnlaceMedido href={extras.siguiente.ruta} punto="siguiente" nota={n.id} className={s.botonSiguiente}>
              Leer siguiente <span aria-hidden="true">→</span>
            </EnlaceMedido>
          </aside>
        ) : null}
      </article>

      {extras && (extras.lineaTiempo.length || extras.masLeidas.length || (interactiva && anunciosPara(anuncios, "nota-lateral", ctxAnuncio).length)) ? (
        <aside className={s.lateral} aria-label="Más sobre el tema">
          {extras.lineaTiempo.length ? (
            <section>
              <h2>Línea de tiempo del tema</h2>
              <ol className={s.lineaTema}>
                {extras.lineaTiempo.map((t) => (
                  <li key={t.id}>
                    {t.publicadaEn ? <time dateTime={t.publicadaEn}>{fecha(t.publicadaEn).split(",")[0]}</time> : null}
                    <a href={t.ruta}>{t.titular}</a>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {espacio("nota-lateral")}
          {extras.masLeidas.length ? (
            <section>
              <h2>Lo más leído</h2>
              <ol className={s.masLeidas}>
                {extras.masLeidas.map((t) => (
                  <li key={t.id}>
                    <a href={t.ruta}>{t.titular}</a>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </aside>
      ) : null}

      {interactiva ? (
        <HerramientasNota
          barra
          id={n.id}
          ruta={n.ruta}
          titular={n.titular}
          minutos={n.tiempoLectura}
          siguiente={extras?.siguiente ? { ruta: extras.siguiente.ruta, titular: extras.siguiente.titular } : null}
        />
      ) : null}
    </div>
  );
}
