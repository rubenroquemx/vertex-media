import type { NodoTipTap } from "@/lib/notas/documento";
import { formatearFechaHora } from "@/lib/fechas";
import { CuerpoNota } from "@/components/nota/CuerpoNota";
import { FormContacto } from "./FormContacto";
import s from "./listado.module.css";

/** Página institucional o legal (14.1), editable en el panel. Contacto suma su formulario. Sin publicidad (10.6). */
export function PaginaFija({ pagina }: { pagina: { slug: string; titulo: string; cuerpo: NodoTipTap; actualizada: string } }) {
  return (
    <article className={s.pagina}>
      <h1>{pagina.titulo}</h1>
      <CuerpoNota doc={pagina.cuerpo} />
      {pagina.slug === "contacto" ? <FormContacto /> : null}
      <p className={s.actualizada}>
        Última actualización: <time dateTime={pagina.actualizada}>{formatearFechaHora(new Date(pagina.actualizada))}</time>
      </p>
    </article>
  );
}
