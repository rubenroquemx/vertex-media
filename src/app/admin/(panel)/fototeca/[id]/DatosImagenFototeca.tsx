"use client";

import { useState } from "react";
import { DatosImagen } from "@/components/editor/SubirImagen";
import type { MediaInfo } from "@/components/editor/tipos";

/** Los mismos campos del editor (texto alternativo, crédito, origen, licencia y pie), guardados al salir. */
export function DatosImagenFototeca({ csrf, imagen }: { csrf: string; imagen: MediaInfo }) {
  const [m, setM] = useState(imagen);
  return <DatosImagen csrf={csrf} imagen={m} alCambiar={setM} />;
}
