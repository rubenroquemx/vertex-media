"use client";

import { useActionState } from "react";
import { Aviso, Boton, Campo, CampoCsrf, Entrada, estilos } from "@/components/admin/ui";
import { invitarUsuario, type EstadoUsuarios } from "./acciones";

export function FormInvitar({ csrf }: { csrf: string }) {
  const [estado, accion, pendiente] = useActionState(invitarUsuario, {} as EstadoUsuarios);
  return (
    <form action={accion} aria-label="Invitar a una persona">
      <CampoCsrf token={csrf} />
      {estado.mensaje ? (
        <Aviso tipo={estado.tipo === "error" ? "error" : "ok"}>
          {estado.mensaje}
          {estado.enlace ? (
            <>
              <br />
              <code>{estado.enlace}</code>
            </>
          ) : null}
        </Aviso>
      ) : null}
      <div className={estilos.fila}>
        <Campo etiqueta="Nombre" id="inv-nombre">
          <Entrada id="inv-nombre" name="nombre" required maxLength={120} />
        </Campo>
        <Campo etiqueta="Correo" id="inv-email">
          <Entrada id="inv-email" name="email" type="email" required />
        </Campo>
        <Campo etiqueta="Rol" id="inv-rol">
          <select id="inv-rol" name="rol" className={estilos.entrada} defaultValue="REDACTOR">
            <option value="REDACTOR">Redactor</option>
            <option value="EDITOR">Editor</option>
            <option value="ADMIN">Administrador</option>
          </select>
        </Campo>
      </div>
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Enviando…" : "Enviar invitación"}
      </Boton>
    </form>
  );
}
