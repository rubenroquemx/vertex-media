import type { Metadata } from "next";
import { connection } from "next/server";
import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "@/styles/globals.css";

export const metadata: Metadata = {
  // URLs absolutas de Open Graph y canónicas (14.3 y 14.4): todas salen de SITE_URL.
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: "Vertex",
  description: "Noticias de política nacional y de Tabasco.",
  openGraph: { siteName: "Vertex", locale: "es_MX", type: "website" },
  twitter: { card: "summary_large_image" },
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
