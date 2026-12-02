"use client";

import { eventoClic, type PuntoInteraccion } from "./evento";

/** Enlace normal que además cuenta el clic como punto de interacción (10.1). */
export function EnlaceMedido({
  href,
  punto,
  nota,
  className,
  children,
}: {
  href: string;
  punto: PuntoInteraccion;
  nota: string | null;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a href={href} className={className} onClick={() => eventoClic(punto, nota)}>
      {children}
    </a>
  );
}
