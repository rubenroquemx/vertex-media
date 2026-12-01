import { NextResponse, type NextRequest } from "next/server";
import { cabecerasSeguridad, construirCsp, generarNonce } from "@/server/seguridad/cabeceras";

/**
 * CSP con nonce y cabeceras de seguridad en cada respuesta (13.1).
 * La revisión de sesión y permisos NO vive aquí: se hace en el servidor, en cada página y acción.
 */
export function proxy(request: NextRequest) {
  const dev = process.env.NODE_ENV === "development";
  const nonce = generarNonce();
  const csp = construirCsp(nonce, { dev });
  const esPanel = request.nextUrl.pathname.startsWith("/admin");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  for (const [k, v] of Object.entries(cabecerasSeguridad({ dev, esPanel }))) {
    response.headers.set(k, v);
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
