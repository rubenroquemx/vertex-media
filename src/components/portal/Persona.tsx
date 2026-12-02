import type { ImagenPublica } from "@/lib/imagenes";
import { Imagen } from "./Imagen";
import s from "./listado.module.css";

/** Tarjeta de una persona (equipo, autores, directorio). Sin foto, sus iniciales. */
export function Persona({
  nombre,
  ruta,
  foto,
  lineas,
}: {
  nombre: string;
  ruta: string;
  foto: ImagenPublica | null;
  lineas: Array<string | null | undefined>;
}) {
  const iniciales = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <li className={s.persona}>
      {foto ? (
        <Imagen img={{ ...foto, alt: "" }} tamanos="64px" />
      ) : (
        <span className={s.iniciales} aria-hidden="true">
          {iniciales}
        </span>
      )}
      <div>
        <a href={ruta}>{nombre}</a>
        {lineas.filter(Boolean).map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>
    </li>
  );
}
