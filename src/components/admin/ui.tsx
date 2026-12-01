import type { ComponentProps, ReactNode } from "react";
import s from "./ui.module.css";

export { s as estilos };

export function Campo({
  etiqueta,
  ayuda,
  id,
  children,
}: {
  etiqueta: string;
  ayuda?: ReactNode;
  id: string;
  children: ReactNode;
}) {
  return (
    <div className={s.campo}>
      <label className={s.etiqueta} htmlFor={id}>
        {etiqueta}
      </label>
      {children}
      {ayuda ? (
        <span className={s.ayuda} id={`${id}-ayuda`}>
          {ayuda}
        </span>
      ) : null}
    </div>
  );
}

export function Entrada(props: ComponentProps<"input">) {
  return <input {...props} className={s.entrada} />;
}

export function Aviso({ tipo = "info", children }: { tipo?: "info" | "error" | "atencion" | "ok"; children: ReactNode }) {
  const clase = tipo === "error" ? s.avisoError : tipo === "atencion" ? s.avisoAtencion : s.aviso;
  return (
    <div className={clase} role={tipo === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function Boton({
  variante = "principal",
  ...props
}: ComponentProps<"button"> & { variante?: "principal" | "secundario" | "peligro" | "texto" }) {
  const clase =
    variante === "secundario"
      ? s.botonSecundario
      : variante === "peligro"
        ? s.botonPeligro
        : variante === "texto"
          ? s.botonTexto
          : s.boton;
  return <button {...props} className={clase} />;
}

/** Campo oculto con el token CSRF de la sesión (13.1). */
export function CampoCsrf({ token }: { token: string }) {
  return <input type="hidden" name="csrf" value={token} />;
}
