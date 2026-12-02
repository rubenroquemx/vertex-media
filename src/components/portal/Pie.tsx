import Link from "next/link";
import type { DatosSitio } from "@/server/portal/sitio";
import { ENLACES_PIE, SIEMPRE } from "./enlaces";
import s from "./portal.module.css";

const NOMBRES_REDES: Record<string, string> = {
  x: "X",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
};

export function Pie({ sitio }: { sitio: DatosSitio }) {
  const redes = Object.entries(sitio.redes).filter(([, url]) => url);
  const visible = (href: string) =>
    SIEMPRE.has(href) || sitio.paginas.includes(href.slice(1));
  return (
    <footer className={s.pie}>
      <div className={s.pieContenido}>
        <div className={s.pieMarca}>
          <Link href="/" className={s.logoPie}>
            {sitio.nombre}
          </Link>
          <p>Política nacional y de Tabasco.</p>
        </div>
        {ENLACES_PIE.map((g) => {
          const enlaces = g.enlaces.filter((e) => visible(e.href));
          return enlaces.length ? (
            <nav key={g.titulo} aria-label={g.titulo}>
              <h2>{g.titulo}</h2>
              <ul>
                {enlaces.map((e) => (
                  <li key={e.href}>
                    <Link href={e.href}>{e.texto}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null;
        })}
        {redes.length > 0 || sitio.whatsapp ? (
          <nav aria-label="Sigue la cobertura">
            <h2>Sigue la cobertura</h2>
            <ul>
              {sitio.whatsapp ? (
                <li>
                  <a href={sitio.whatsapp} rel="noopener">
                    Canal de WhatsApp
                  </a>
                </li>
              ) : null}
              {redes.map(([red, url]) => (
                <li key={red}>
                  <a href={url} rel="noopener me">
                    {NOMBRES_REDES[red] ?? red}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
      <p className={s.pieLegal}>
        © {new Date().getFullYear()} {sitio.nombre}. Las notas de opinión son
        responsabilidad de quien las firma.
      </p>
    </footer>
  );
}
