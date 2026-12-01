"use client";

import { useActionState } from "react";
import { Aviso, Boton, Campo, CampoCsrf, Entrada, estilos } from "@/components/admin/ui";
import { crearSeccion, type EstadoSecciones } from "./acciones";

export function FormSeccion({ csrf }: { csrf: string }) {
  const [e, accion, pendiente] = useActionState(crearSeccion, {} as EstadoSecciones);
  return (
    <form action={accion} aria-label="Nueva sección">
      <CampoCsrf token={csrf} />
      {e.mensaje ? <Aviso tipo={e.tipo === "error" ? "error" : "ok"}>{e.mensaje}</Aviso> : null}
      <div className={estilos.fila}>
        <Campo etiqueta="Nombre" id="s-nombre">
          <Entrada id="s-nombre" name="nombre" required maxLength={60} />
        </Campo>
        <Campo etiqueta="Orden en el menú" id="s-orden">
          <Entrada id="s-orden" name="orden" type="number" min={0} max={999} defaultValue={10} />
        </Campo>
      </div>
      <Boton type="submit" disabled={pendiente}>
        Crear sección
      </Boton>
    </form>
  );
}
