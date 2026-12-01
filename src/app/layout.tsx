import type { Metadata } from "next";
import { connection } from "next/server";
import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Vertex",
  description: "Noticias de política nacional y de Tabasco.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // La CSP con nonce exige generar cada página por solicitud (DECISIONES A1).
  await connection();
  return (
    <html lang="es-MX">
      <body>{children}</body>
    </html>
  );
}
