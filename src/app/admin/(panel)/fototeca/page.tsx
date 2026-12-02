import Link from "next/link";
import { Boton, estilos } from "@/components/admin/ui";
import { requerirSesion } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigirPagina } from "@/server/permisos-pagina";
import { buscarFototeca, FOTOS_POR_PAGINA } from "@/server/media/fototeca";
import { paginaValida } from "@/lib/paginas";
import { SubidaMasiva } from "./ClientesFototeca";
import n from "../notas/notas.module.css";
import s from "./fototeca.module.css";

export const metadata = { title: "Fototeca" };

const ORIGEN: Record<string, string> = {
  PROPIA: "Propia",
  OFICIAL: "Oficial",
  COMMONS: "Commons",
  AGENCIA: "Agencia",
  TERCERO: "De otro medio",
  TARJETA: "Tarjeta",
  IA_ILUSTRACION: "Ilustración IA",
};

/** Fototeca (SPEC 12.6): carga masiva y búsqueda por texto, etiqueta y mes, con la marca de "ya usada". */
export default async function Fototeca({ searchParams }: { searchParams: Promise<{ q?: string; etiqueta?: string; mes?: string; pagina?: string }> }) {
  const { usuario, csrf } = await requerirSesion();
  exigirPagina(usuario.rol, "nota.crear");
  const f = await searchParams;
  const q = typeof f.q === "string" ? f.q.slice(0, 100) : "";
  const etiqueta = typeof f.etiqueta === "string" && /^[a-z0-9-]{1,120}$/.test(f.etiqueta) ? f.etiqueta : "";
  const mes = typeof f.mes === "string" && /^\d{4}-\d{2}$/.test(f.mes) ? f.mes : "";
  const pagina = paginaValida(f.pagina);
  const [r, etiquetas] = await Promise.all([
    buscarFototeca({ q, etiqueta, mes, pagina }),
    prisma.tag.findMany({
      where: { deletedAt: null, fotos: { some: { deletedAt: null } } },
      orderBy: { nombre: "asc" },
      select: { nombre: true, slug: true },
    }),
  ]);
  const paginas = Math.max(1, Math.ceil(r.total / FOTOS_POR_PAGINA));
  const enlace = (p: number) => `/admin/fototeca?${new URLSearchParams({ ...(q ? { q } : {}), ...(etiqueta ? { etiqueta } : {}), ...(mes ? { mes } : {}), pagina: String(p) })}`;
  return (
    <>
      <h1 className={n.titulo}>Fototeca</h1>
      <p>Fotos propias y del equipo. Son la mejor opción para Google Discover. La ubicación GPS de la cámara nunca se guarda.</p>
      <SubidaMasiva csrf={csrf} />

      <form className={n.filtros} method="get" role="search" aria-label="Buscar fotos">
        <label>
          Buscar
          <input name="q" defaultValue={q} className={estilos.entrada} placeholder="Persona, lugar, crédito…" maxLength={100} />
        </label>
        <label>
          Etiqueta
          <select name="etiqueta" defaultValue={etiqueta} className={estilos.entrada}>
            <option value="">Todas</option>
            {etiquetas.map((t) => (
              <option key={t.slug} value={t.slug}>
                {t.nombre}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mes
          <input type="month" name="mes" defaultValue={mes} className={estilos.entrada} />
        </label>
        <Boton type="submit" variante="secundario">
          Filtrar
        </Boton>
      </form>

      <p className={s.estado}>
        {r.total} {r.total === 1 ? "foto" : "fotos"}
      </p>
      <ul className={s.rejilla}>
        {r.fotos.map((x) => (
          <li key={x.id} className={s.foto}>
            <Link href={`/admin/fototeca/${x.id}`} className={s.enlaceFoto}>
              {/* eslint-disable-next-line @next/next/no-img-element -- variante propia */}
              {x.url ? <img src={x.url} alt="" loading="lazy" /> : null}
              <span className={s.altFoto}>{x.alt || "Falta el texto alternativo"}</span>
            </Link>
            <span className={s.datoFoto}>
              {ORIGEN[x.origen] ?? x.origen} · {x.ancho} × {x.alto} px
            </span>
            <span className={s.datoFoto}>{x.credito || "Falta el crédito"}</span>
            <span className={x.usos ? s.usada : s.datoFoto}>
              {x.usos ? `Ya usada en ${x.usos} ${x.usos === 1 ? "nota" : "notas"}` : "Sin usar"}
            </span>
          </li>
        ))}
      </ul>
      {paginas > 1 ? (
        <nav aria-label="Páginas" className={s.paginas}>
          {pagina > 1 ? <Link href={enlace(pagina - 1)}>← Más recientes</Link> : null}
          <span>
            Página {pagina} de {paginas}
          </span>
          {pagina < paginas ? <Link href={enlace(pagina + 1)}>Anteriores →</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
