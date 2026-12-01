import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Vertex",
  description: "Noticias de política nacional y de Tabasco.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body>{children}</body>
    </html>
  );
}
