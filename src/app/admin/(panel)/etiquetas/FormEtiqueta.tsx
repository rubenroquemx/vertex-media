"use client";

import { useActionState } from "react";
import { Aviso, Boton, Campo, CampoCsrf, Entrada, estilos } from "@/components/admin/ui";
import { crearEtiqueta, type EstadoEtiquetas } from "./acciones";

export function FormEtiqueta({ csrf }: { csrf: string }) {
  const [e, accion, pendiente] = useActionState(crearEtiqueta, {} as EstadoEtiquetas);
  return (
    <form action={accion} aria-label="Nueva etiqueta">
      <CampoCsrf token={csrf} />
      {e.mensaje ? <Aviso tipo={e.tipo === "error" ? "error" : "ok"}>{e.mensaje}</Aviso> : null}
      <div className={estilos.fila}>
        <Campo etiqueta="Nombre" id="t-nombre">
          <Entrada id="t-nombre" name="nombre" required maxLength={120} />
        </Campo>
        <Campo etiqueta="Tipo" id="t-tipo">
          <select id="t-tipo" name="tipo" className={estilos.entrada} defaultValue="TEMA">
            <option value="TEMA">Tema</option>
            <option value="PERSONA">Persona</option>
            <option value="INSTITUCION">Institución</option>
          </select>
        </Campo>
        <Campo etiqueta="Descripción (opcional)" id="t-descripcion">
          <Entrada id="t-descripcion" name="descripcion" maxLength={500} />
        </Campo>
      </div>
      <Boton type="submit" disabled={pendiente}>
        Crear etiqueta
      </Boton>
    </form>
  );
}
