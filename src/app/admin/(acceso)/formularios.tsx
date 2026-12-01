"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Aviso, Boton, Campo, Entrada, estilos } from "@/components/admin/ui";
import {
  aceptarInvitacion,
  activarDobleFactor,
  entrar,
  restablecer,
  solicitarRecuperacion,
  verificar,
  type EstadoFormulario,
} from "./acciones";

const inicial: EstadoFormulario = {};

function Mensaje({ estado }: { estado: EstadoFormulario }) {
  if (!estado.mensaje) return null;
  return <Aviso tipo={estado.tipo === "error" ? "error" : "ok"}>{estado.mensaje}</Aviso>;
}

export function FormEntrar() {
  const [estado, accion, pendiente] = useActionState(entrar, inicial);
  return (
    <form action={accion} noValidate={false}>
      <Mensaje estado={estado} />
      <Campo etiqueta="Correo" id="email">
        <Entrada id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </Campo>
      <Campo etiqueta="Contraseña" id="password">
        <Entrada id="password" name="password" type="password" autoComplete="current-password" required />
      </Campo>
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Entrando…" : "Entrar"}
      </Boton>
    </form>
  );
}

export function FormVerificar() {
  const [estado, accion, pendiente] = useActionState(verificar, inicial);
  return (
    <form action={accion}>
      <Mensaje estado={estado} />
      <Campo
        etiqueta="Código de verificación"
        id="codigo"
        ayuda="Los 6 dígitos de tu aplicación de autenticación, o uno de tus códigos de recuperación."
      >
        <Entrada
          id="codigo"
          name="codigo"
          autoComplete="one-time-code"
          inputMode="text"
          required
          autoFocus
          aria-describedby="codigo-ayuda"
        />
      </Campo>
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Verificando…" : "Verificar"}
      </Boton>
    </form>
  );
}

export function FormActivarDobleFactor() {
  const [estado, accion, pendiente] = useActionState(activarDobleFactor, inicial);
  if (estado.codigos) {
    return (
      <div>
        <Aviso tipo="ok">Listo: el doble factor quedó activado.</Aviso>
        <p>
          <strong>Guarda estos 10 códigos de recuperación</strong> en un lugar seguro. Cada uno sirve una sola vez si
          pierdes tu teléfono. No se volverán a mostrar.
        </p>
        <ul className={estilos.codigos} aria-label="Códigos de recuperación">
          {estado.codigos.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <Link className={estilos.boton} href="/admin">
          Ya los guardé, ir al panel
        </Link>
      </div>
    );
  }
  return (
    <form action={accion}>
      <Mensaje estado={estado} />
      <Campo etiqueta="Código de 6 dígitos" id="codigo" ayuda="El que muestra tu aplicación después de escanear el código QR.">
        <Entrada
          id="codigo"
          name="codigo"
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9 ]*"
          required
          aria-describedby="codigo-ayuda"
        />
      </Campo>
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Activando…" : "Activar doble factor"}
      </Boton>
    </form>
  );
}

export function FormRecuperar() {
  const [estado, accion, pendiente] = useActionState(solicitarRecuperacion, inicial);
  if (estado.tipo === "ok") return <Aviso tipo="ok">{estado.mensaje}</Aviso>;
  return (
    <form action={accion}>
      <Mensaje estado={estado} />
      <Campo etiqueta="Correo de tu cuenta" id="email">
        <Entrada id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </Campo>
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Enviando…" : "Enviar enlace"}
      </Boton>
    </form>
  );
}

function CamposContrasenaNueva() {
  return (
    <>
      <Campo
        etiqueta="Contraseña nueva"
        id="password"
        ayuda="Al menos 12 caracteres. Una frase de varias palabras es fácil de recordar y difícil de adivinar."
      >
        <Entrada
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          aria-describedby="password-ayuda"
        />
      </Campo>
      <Campo etiqueta="Repite la contraseña" id="confirmar">
        <Entrada id="confirmar" name="confirmar" type="password" autoComplete="new-password" minLength={12} required />
      </Campo>
    </>
  );
}

export function FormRestablecer({ token }: { token: string }) {
  const [estado, accion, pendiente] = useActionState(restablecer, inicial);
  return (
    <form action={accion}>
      <Mensaje estado={estado} />
      <input type="hidden" name="token" value={token} />
      <CamposContrasenaNueva />
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Guardando…" : "Guardar contraseña"}
      </Boton>
    </form>
  );
}

export function FormInvitacion({ token }: { token: string }) {
  const [estado, accion, pendiente] = useActionState(aceptarInvitacion, inicial);
  return (
    <form action={accion}>
      <Mensaje estado={estado} />
      <input type="hidden" name="token" value={token} />
      <CamposContrasenaNueva />
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Guardando…" : "Crear mi contraseña"}
      </Boton>
    </form>
  );
}
