import type { Metadata } from "next";
import s from "./acceso.module.css";

export const metadata: Metadata = {
  title: "Panel · Vertex",
  robots: { index: false, follow: false },
};

export default function LayoutAcceso({ children }: { children: React.ReactNode }) {
  return (
    <main className={s.pagina}>
      <div className={s.tarjeta}>
        <p className={s.marca}>
          Vertex<span>Panel editorial</span>
        </p>
        {children}
      </div>
    </main>
  );
}
