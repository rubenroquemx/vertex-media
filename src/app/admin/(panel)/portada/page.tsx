import Link from "next/link";
import { Aviso, Boton, CampoCsrf, estilos } from "@/components/admin/ui";
import { formatearFechaHora } from "@/lib/fechas";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { leerConfigPortada, MAX_ESENCIAL } from "@/server/portal/portada";
import { guardarPortada } from "./acciones";
import s from "../notas/notas.module.css";
import p from "./portada.module.css";

export const metadata = { title: "Portada" };

/** Pantalla "Portada" (SPEC 10): qué nota va en cada espacio. Lo demás de la portada sale solo. */
export default async function PantallaPortada({ searchParams }: { searchParams: Promise<{ guardado?: string; error?: string }> }) {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "portada.administrar");
  const q = await searchParams;
  const [config, notas] = await Promise.all([
    leerConfigPortada(),
    prisma.article.findMany({
      where: { estado: "PUBLICADA", deletedAt: null },
      orderBy: { publicadaEn: "desc" },
      take: 80,
      select: { id: true, titular: true, cobertura: true, publicadaEn: true },
    }),
  ]);
  const opciones = notas.map((n) => (
    <option key={n.id} value={n.id}>
      {n.cobertura === "TABASCO" ? "◆ " : n.cobertura === "NACIONAL" ? "● " : ""}
      {n.titular} · {n.publicadaEn ? formatearFechaHora(n.publicadaEn) : ""}
    </option>
  ));
  return (
    <>
      <h1 className={s.titulo}>Portada</h1>
      <p>
        Elige la nota principal, las líneas de &quot;Lo esencial hoy&quot; y la franja &quot;En vivo&quot;. Lo último, Verificamos,
        Opinión y Entiende el tema se llenan solos con lo publicado. <Link href="/" target="_blank">Ver la portada ↗</Link>
      </p>
      {q.guardado ? <Aviso tipo="ok">Portada guardada. Ya se ve en el portal.</Aviso> : null}
      {q.error ? <Aviso tipo="error">{q.error}</Aviso> : null}
      {notas.length === 0 ? <Aviso tipo="atencion">Todavía no hay notas publicadas para elegir.</Aviso> : null}

      <form action={guardarPortada} className={p.form}>
        <CampoCsrf token={csrf} />
        <fieldset className={p.grupo}>
          <legend>Nota principal</legend>
          <label htmlFor="principalId">Nota</label>
          <select id="principalId" name="principalId" className={estilos.entrada} defaultValue={config.principalId ?? ""}>
            <option value="">La más reciente (automático)</option>
            {opciones}
          </select>
        </fieldset>

        <fieldset className={p.grupo}>
          <legend>Lo esencial hoy (hasta {MAX_ESENCIAL})</legend>
          <p className={p.ayuda}>Un hecho clave por línea. Si no eliges ninguna, se muestran las más recientes.</p>
          {Array.from({ length: MAX_ESENCIAL }, (_, i) => {
            const e = config.esencial[i];
            return (
              <div key={i} className={p.fila}>
                <div>
                  <label htmlFor={`esencial_${i}`}>Nota {i + 1}</label>
                  <select id={`esencial_${i}`} name={`esencial_${i}`} className={estilos.entrada} defaultValue={e?.id ?? ""}>
                    <option value="">Ninguna</option>
                    {opciones}
                  </select>
                </div>
                <div>
                  <label htmlFor={`linea_${i}`}>Línea corta (opcional)</label>
                  <input
                    id={`linea_${i}`}
                    name={`linea_${i}`}
                    className={estilos.entrada}
                    maxLength={120}
                    defaultValue={e?.linea ?? ""}
                    placeholder="Si la dejas vacía, se usa el titular"
                  />
                </div>
              </div>
            );
          })}
        </fieldset>

        <fieldset className={p.grupo}>
          <legend>Franja &quot;En vivo&quot;</legend>
          <label className={p.casilla}>
            <input type="checkbox" name="enVivo_activo" defaultChecked={config.enVivo.activo} /> Mostrar la franja En vivo
          </label>
          <label htmlFor="enVivo_texto">Qué está pasando</label>
          <input id="enVivo_texto" name="enVivo_texto" className={estilos.entrada} maxLength={140} defaultValue={config.enVivo.texto} />
          <label htmlFor="enVivo_enlace">Enlace (opcional)</label>
          <input
            id="enVivo_enlace"
            name="enVivo_enlace"
            className={estilos.entrada}
            maxLength={500}
            defaultValue={config.enVivo.enlace}
            placeholder="/congresos/sesion-del-pleno o https://…"
          />
        </fieldset>

        <Boton type="submit">Guardar portada</Boton>
      </form>
    </>
  );
}
