"use client";

import { useActionState } from "react";
import { Aviso, Boton, Campo, CampoCsrf, Entrada, estilos } from "@/components/admin/ui";
import { cambiarPassword, guardarPerfil, type EstadoCuenta } from "./acciones";

function Mensaje({ e }: { e: EstadoCuenta }) {
  return e.mensaje ? <Aviso tipo={e.tipo === "error" ? "error" : "ok"}>{e.mensaje}</Aviso> : null;
}

export function FormPerfil({ csrf, nombre, bio }: { csrf: string; nombre: string; bio: string }) {
  const [e, accion, pendiente] = useActionState(guardarPerfil, {});
  return (
    <form action={accion}>
      <CampoCsrf token={csrf} />
      <Mensaje e={e} />
      <Campo etiqueta="Nombre (así firmas tus notas)" id="p-nombre">
        <Entrada id="p-nombre" name="nombre" defaultValue={nombre} required maxLength={120} />
      </Campo>
      <Campo etiqueta="Bio corta" id="p-bio" ayuda="Máximo 300 caracteres. Aparece en tu página de autor.">
        <textarea id="p-bio" name="bio" className={estilos.entrada} defaultValue={bio} maxLength={300} />
      </Campo>
      <Boton type="submit" disabled={pendiente}>
        Guardar perfil
      </Boton>
    </form>
  );
}

export function FormPassword({ csrf }: { csrf: string }) {
  const [e, accion, pendiente] = useActionState(cambiarPassword, {});
  return (
    <form action={accion}>
      <CampoCsrf token={csrf} />
      <Mensaje e={e} />
      <Campo etiqueta="Contraseña actual" id="c-actual">
        <Entrada id="c-actual" name="actual" type="password" autoComplete="current-password" required />
      </Campo>
      <Campo etiqueta="Contraseña nueva" id="c-nueva" ayuda="Al menos 12 caracteres.">
        <Entrada id="c-nueva" name="password" type="password" autoComplete="new-password" minLength={12} required />
      </Campo>
      <Campo etiqueta="Repite la contraseña nueva" id="c-confirmar">
        <Entrada id="c-confirmar" name="confirmar" type="password" autoComplete="new-password" minLength={12} required />
      </Campo>
      <Boton type="submit" disabled={pendiente}>
        Cambiar contraseña
      </Boton>
    </form>
  );
}
