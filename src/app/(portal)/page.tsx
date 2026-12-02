import type { Metadata } from "next";
import Link from "next/link";
import { diasHasta, formatearHora } from "@/lib/fechas";
import { EtiquetaCobertura } from "@/components/portal/Etiquetas";
import { MapaTabasco } from "@/components/portal/MapaTabasco";
import { Persona } from "@/components/portal/Persona";
import { TarjetaNota } from "@/components/portal/TarjetaNota";
import {
  ElegirMunicipio,
  EscucharResumen,
  FiltroLoUltimo,
} from "@/components/portal/portada/Interactivos";
import { datosPortada } from "@/server/portal/portada";
import { historiasVigentes } from "@/server/historias";
import { Historias } from "@/components/portal/historias/Historias";
import { FormBoletin } from "@/components/portal/boletin/FormBoletin";
import { EspacioPublicidad } from "@/components/portal/publicidad/EspacioPublicidad";
import { anunciosVigentes } from "@/server/portal/anuncios";
import { env } from "@/server/env";
import { metadatosPagina } from "@/server/portal/metadatos";
import { datosSitio } from "@/server/portal/sitio";
import { JsonLd } from "@/components/JsonLd";
import { sitioWeb } from "@/lib/seo/jsonld";
import { datosMedio } from "@/server/portal/jsonld";
import s from "@/components/portal/portada/portada.module.css";
import l from "@/components/portal/listado.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const sitio = await datosSitio();
  return metadatosPagina({
    titulo: `${sitio.nombre} · Política nacional y de Tabasco`,
    descripcion:
      "Noticias de política nacional y de Tabasco: Congreso, gobierno, elecciones 2027 y tus 17 municipios.",
    ruta: "/",
    medio: sitio.nombre,
  });
}

// Jornada electoral federal y local de 2027 (lienzo v2, "Rumbo a 2027").
const JORNADA_2027 = new Date("2027-06-06T08:00:00-06:00");

const VEREDICTO = {
  VERDADERO: { texto: "✓ Verdadero", clase: s.vVerdadero },
  ENGANOSO: { texto: "! Engañoso", clase: s.vEnganoso },
  FALSO: { texto: "✕ Falso", clase: s.vFalso },
} as const;

/** Portada del lienzo v2 (SPEC 10). */
export default async function Portada() {
  const [p, sitio, historias, anuncios] = await Promise.all([
    datosPortada(),
    datosSitio(),
    historiasVigentes(),
    anunciosVigentes(),
  ]);
  const adsense = env().ADSENSE_CLIENTE;
  const dias = diasHasta(JORNADA_2027);
  const palabrasEsencial = p.esencial.reduce(
    (a, e) => a + e.linea.split(/\s+/).length,
    0,
  );
  return (
    <div className={s.portada}>
      <h1 className="sr-only">
        {sitio.nombre}: política nacional y de Tabasco
      </h1>
      <JsonLd datos={sitioWeb(datosMedio(sitio))} />

      {/* Historias del día, justo debajo del selector de edición (10.2). */}
      <Historias
        categorias={historias}
        esencial={p.esencial.map((e) => e.linea)}
      />

      {p.enVivo ? (
        <div className={s.enVivo}>
          <strong>
            <span aria-hidden="true" className={s.punto} /> En vivo
          </strong>
          <span className={s.enVivoTexto}>{p.enVivo.texto}</span>
          {p.enVivo.enlace ? (
            <a href={p.enVivo.enlace}>Seguir minuto a minuto →</a>
          ) : null}
        </div>
      ) : null}

      {p.esencial.length ? (
        <section className={s.esencial} aria-labelledby="esencial-titulo">
          <div className={s.esencialCabeza}>
            <span className={s.antetitulo}>Lo esencial hoy</span>
            <h2 id="esencial-titulo">La política del día en 2 minutos</h2>
            <EscucharResumen
              lineas={p.esencial.map((e) => e.linea)}
              minutos={Math.max(1, Math.round(palabrasEsencial / 150))}
            />
          </div>
          <ol className={s.esencialLista}>
            {p.esencial.map(({ nota, linea }) => (
              <li key={nota.id} data-cobertura={nota.cobertura ?? undefined}>
                <EtiquetaCobertura
                  cobertura={nota.cobertura}
                  municipio={nota.municipio?.nombre}
                />{" "}
                {linea}{" "}
                <a href={nota.ruta} aria-label={`Leer: ${nota.titular}`}>
                  Leer
                </a>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className={s.principalYUltimo}>
        {p.principal ? (
          <div className={s.principal}>
            <TarjetaNota
              n={p.principal}
              variante="destacada"
              nivel={2}
              principal
            />
            <EspacioPublicidad
              anuncios={anuncios}
              espacio="portada-superior"
              adsense={adsense}
            />
          </div>
        ) : (
          <p className={l.vacio}>Muy pronto, las primeras notas.</p>
        )}
        <section className={s.ultimo} aria-labelledby="ultimo-titulo">
          <h2 id="ultimo-titulo" className={s.tituloModulo}>
            Lo último
          </h2>
          <FiltroLoUltimo>
            <ol className={s.listaUltimo}>
              {p.ultimas.map((n) => (
                <li key={n.id} data-cobertura={n.cobertura ?? undefined}>
                  <time dateTime={n.publicadaEn ?? undefined}>
                    {n.publicadaEn
                      ? formatearHora(new Date(n.publicadaEn))
                      : ""}
                  </time>
                  <span>
                    <EtiquetaCobertura
                      cobertura={n.cobertura}
                      municipio={n.municipio?.nombre}
                    />
                    <a href={n.ruta}>{n.titular}</a>
                  </span>
                </li>
              ))}
            </ol>
          </FiltroLoUltimo>
        </section>
      </div>

      <EspacioPublicidad
        anuncios={anuncios}
        espacio="portada-medio"
        adsense={adsense}
      />

      <section aria-labelledby="herramientas-titulo">
        <h2 id="herramientas-titulo" className={s.tituloSeccion}>
          Herramientas para entender la política
        </h2>
        <div className={s.tarjetas}>
          <div className={s.tarjeta}>
            <span className={s.tag}>Rumbo a 2027</span>
            <strong>Jornada electoral: domingo 6 de junio de 2027</strong>
            <div className={s.cuenta}>
              <span className={s.dias}>
                <strong>{dias}</strong>
                <span>{dias === 1 ? "día" : "días"}</span>
              </span>
              <span>
                Diputación federal, Congreso local y 17 ayuntamientos de
                Tabasco.
              </span>
            </div>
            <Link href="/elecciones-2027">Aspirantes, fechas y reglas →</Link>
          </div>
          <section className={s.tarjeta} aria-labelledby="municipio-titulo">
            <h3 id="municipio-titulo" className={s.tag}>
              ◆ Tu municipio
            </h3>
            <MapaTabasco
              titulo="Mapa esquemático de los 17 municipios de Tabasco"
              enlaces
            />
            <ElegirMunicipio municipios={sitio.municipios} />
          </section>
        </div>
      </section>

      <div className={s.dosColumnas}>
        {p.verificamos.length ? (
          <section className={s.tarjeta} aria-labelledby="verificamos-titulo">
            <div className={s.cabezaModulo}>
              <h2 id="verificamos-titulo">Verificamos</h2>
              <Link href="/como-verificamos">Cómo verificamos</Link>
            </div>
            <ul className={s.verificamos}>
              {p.verificamos.map((v) => (
                <li key={v.nota.id}>
                  {v.veredicto ? (
                    <span
                      className={`${s.veredicto} ${VEREDICTO[v.veredicto].clase}`}
                    >
                      {VEREDICTO[v.veredicto].texto}
                    </span>
                  ) : null}
                  <a href={v.nota.ruta}>
                    {v.declaracion ? `“${v.declaracion}”` : v.nota.titular}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {p.opinion.length ? (
          <section className={s.opinion} aria-labelledby="opinion-titulo">
            <h2 id="opinion-titulo" className={s.tagOpinion}>
              Opinión
            </h2>
            <ul>
              {p.opinion.map((n) => (
                <li key={n.id}>
                  <a href={n.ruta}>{n.titular}</a>
                  <span>{n.autor.nombre}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {p.entiende.length ? (
          <section className={s.entiende} aria-labelledby="entiende-titulo">
            <h2 id="entiende-titulo" className={s.tag}>
              Entiende el tema
            </h2>
            <ul>
              {p.entiende.map((n) => (
                <li key={n.id}>
                  <a href={n.ruta}>{n.titular}</a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {p.personas.length ? (
        <section aria-labelledby="quien-titulo">
          <div className={s.cabezaSeccion}>
            <h2 id="quien-titulo" className={s.tituloSeccion}>
              Quién es quién
            </h2>
            <Link href="/tema">Directorio completo →</Link>
          </div>
          <ul className={l.personas}>
            {p.personas.map((x) => (
              <Persona
                key={x.slug}
                nombre={x.nombre}
                ruta={`/tema/${x.slug}`}
                foto={x.foto}
                lineas={[x.cargo]}
              />
            ))}
          </ul>
        </section>
      ) : null}

      <FormBoletin whatsapp={sitio.whatsapp} />
    </div>
  );
}
