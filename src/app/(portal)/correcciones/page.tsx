import Link from "next/link";
import { formatearFechaHora } from "@/lib/fechas";
import { correccionesPublicas } from "@/server/notas/publico";
import s from "../portal.module.css";

export const metadata = { title: "Correcciones | Vertex" };

export default async function Correcciones() {
  const lista = await correccionesPublicas();
  return (
    <main className={s.provisional}>
      <h1>Correcciones</h1>
      <p>Cuando corregimos un error en una nota publicada, lo registramos aquí y en la propia nota.</p>
      {lista.length === 0 ? (
        <p>Aún no hay correcciones publicadas.</p>
      ) : (
        <ul>
          {lista.map((c, i) => (
            <li key={i}>
              <time dateTime={c.createdAt.toISOString()}>{formatearFechaHora(c.createdAt)}</time> ·{" "}
              {c.article.seccion ? (
                <Link href={`/${c.article.seccion.slug}/${c.article.slug}`}>{c.article.titular}</Link>
              ) : (
                c.article.titular
              )}
              : {c.textoCorreccion}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
