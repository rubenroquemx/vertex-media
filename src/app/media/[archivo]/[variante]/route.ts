import { readFile } from "node:fs/promises";
import path from "node:path";
import { carpetaMedia } from "@/server/media/servicio";

const TIPOS = { webp: "image/webp", avif: "image/avif" } as const;

/** Sirve las variantes de imagen desde STORAGE_PATH. Nombres validados: sin rutas relativas. */
export async function GET(_req: Request, { params }: { params: Promise<{ archivo: string; variante: string }> }) {
  const { archivo, variante } = await params;
  // Variantes ("800.webp") y recortes por punto focal ("16x9-800.webp"). La copia "fuente.webp" no se sirve.
  const m = /^(?:(?:16x9|4x3|1x1|9x16|og)-)?(\d{2,4})\.(webp|avif)$/.exec(variante);
  if (!/^[a-f0-9]{32}$/.test(archivo) || !m) return new Response("No encontrada", { status: 404 });
  try {
    const datos = await readFile(path.join(carpetaMedia(), archivo, variante));
    return new Response(new Uint8Array(datos), {
      headers: {
        "Content-Type": TIPOS[m[2] as keyof typeof TIPOS],
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("No encontrada", { status: 404 });
  }
}
