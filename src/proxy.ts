import { NextResponse, type NextRequest } from "next/server";
import { cabecerasSeguridad, construirCsp, generarNonce } from "@/server/seguridad/cabeceras";
import { SLUGS_RESERVADOS } from "@/lib/slug";

/**
 * 1. Direcciones de nota (/seccion/slug): redirección 301 si cambió, 410 si se retiró (SPEC 9, 12.3).
 * 2. CSP con nonce y cabeceras de seguridad en cada respuesta (13.1).
 * La revisión de sesión y permisos NO vive aquí: se hace en el servidor, en cada página y acción.
 */

const RUTA_NOTA = /^\/([a-z0-9-]{1,120})\/([a-z0-9-]{1,120})\/?$/;

function aplicarCabeceras(response: NextResponse, csp: string, dev: boolean, esPanel: boolean) {
  response.headers.set("Content-Security-Policy", csp);
  for (const [k, v] of Object.entries(cabecerasSeguridad({ dev, esPanel }))) response.headers.set(k, v);
  return response;
}

async function rutaNota(request: NextRequest, csp: string, dev: boolean): Promise<NextResponse | null> {
  const m = RUTA_NOTA.exec(request.nextUrl.pathname);
  if (!m || SLUGS_RESERVADOS.has(m[1]!) || m[1] === "media") return null;
  try {
    // Import diferido: solo estas rutas tocan la base de datos.
    const { resolverRutaNota } = await import("@/server/notas/publico");
    const r = await resolverRutaNota(`/${m[1]}/${m[2]}`, m[2]!);
    if (r?.tipo === "301") {
      return aplicarCabeceras(NextResponse.redirect(new URL(r.destino, request.url), 301), csp, dev, false);
    }
    if (r?.tipo === "410") {
      const html =
        '<!doctype html><html lang="es-MX"><meta charset="utf-8"><title>Nota retirada | Vertex</title>' +
        '<meta name="robots" content="noindex"><main><h1>Esta nota fue retirada</h1>' +
        '<p>El medio la retiró de su sitio. Consulta la <a href="/correcciones">página de correcciones</a> o la <a href="/">portada</a>.</p></main></html>';
      return aplicarCabeceras(
        new NextResponse(html, { status: 410, headers: { "Content-Type": "text/html; charset=utf-8" } }),
        csp,
        dev,
        false,
      );
    }
  } catch {
    // Si la base de datos no responde, se sigue al render normal (que responderá 404 o la nota).
  }
  return null;
}

export async function proxy(request: NextRequest) {
  const dev = process.env.NODE_ENV === "development";
  const nonce = generarNonce();
  const esPanel = request.nextUrl.pathname.startsWith("/admin");
  const csp = construirCsp(nonce, { dev, panel: esPanel, adsense: Boolean(process.env.ADSENSE_CLIENTE) });

  if (!esPanel && request.method === "GET") {
    const especial = await rutaNota(request, csp, dev);
    if (especial) return especial;
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  return aplicarCabeceras(NextResponse.next({ request: { headers: requestHeaders } }), csp, dev, esPanel);
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|media/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
