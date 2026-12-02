import { headers } from "next/headers";
import { serializarJsonLd, type Json } from "@/lib/seo/jsonld";

/** Datos estructurados (12.3) en un <script type="application/ld+json"> con el nonce de la CSP (13.1). */
export async function JsonLd({ datos }: { datos: Json | Json[] }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: serializarJsonLd(datos) }} />;
}
