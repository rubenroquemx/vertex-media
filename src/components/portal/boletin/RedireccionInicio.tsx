"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const SEGUNDOS = 6;

/**
 * Después de confirmar el boletín: cuenta atrás y lleva al inicio (pedido de Rubén, D66).
 * Se puede detener (WCAG 2.2.1, tiempo ajustable) o ir de inmediato.
 */
export function RedireccionInicio() {
  const router = useRouter();
  const [restan, setRestan] = useState(SEGUNDOS);
  const [detenida, setDetenida] = useState(false);

  useEffect(() => {
    if (detenida) return;
    if (restan <= 0) {
      router.push("/");
      return;
    }
    const t = setTimeout(() => setRestan((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [restan, detenida, router]);

  if (detenida) {
    return (
      <p>
        <Link href="/">Ir al inicio</Link>
      </p>
    );
  }
  return (
    <p>
      Te llevamos al inicio en {restan} {restan === 1 ? "segundo" : "segundos"}. <Link href="/">Ir ahora</Link> ·{" "}
      <button type="button" onClick={() => setDetenida(true)}>
        Quedarme aquí
      </button>
    </p>
  );
}
