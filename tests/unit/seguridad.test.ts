import { describe, expect, it } from "vitest";
import { cabecerasSeguridad, construirCsp, generarNonce } from "@/server/seguridad/cabeceras";
import { cifrar, descifrar } from "@/server/crypto/cifrado";
import { AlmacenMemoria, LIMITES, revisarLimite } from "@/server/seguridad/limites";
import { origenPermitido, tokenCsrf, tokenCsrfValido } from "@/server/seguridad/csrf";
import { jsonParaScript, limpiarHtml, quitarSecretos, soloTexto } from "@/server/seguridad/limpiar";

const CLAVE = "0123456789abcdef".repeat(4);

describe("cabeceras y CSP", () => {
  it("genera un nonce distinto cada vez", () => {
    expect(generarNonce()).not.toBe(generarNonce());
  });

  it("la CSP de producción no permite scripts en línea ni eval", () => {
    const csp = construirCsp("abc", { dev: false });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it("los dominios de Google para anuncios solo se abren en el portal y con AdSense configurado", () => {
    expect(construirCsp("abc", { dev: false })).not.toContain("googlesyndication");
    expect(construirCsp("abc", { dev: false, adsense: true })).toMatch(/frame-src [^;]*googlesyndication/);
    expect(construirCsp("abc", { dev: false, adsense: true, panel: true })).not.toContain("googlesyndication");
    // Los scripts siguen solo con nonce: AdSense lo carga un script propio (strict-dynamic).
    expect(construirCsp("abc", { dev: false, adsense: true })).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic';");
  });

  it("solo el panel acepta imágenes de Wikimedia Commons; el portal, solo las propias", () => {
    expect(construirCsp("abc", { dev: false, panel: true })).toContain("img-src 'self' blob: data: https://upload.wikimedia.org https://thumb.wikimedia.org");
    expect(construirCsp("abc", { dev: false })).toContain("img-src 'self' blob: data:;");
  });

  it("producción lleva HSTS; el panel lleva noindex y sin caché", () => {
    const h = cabecerasSeguridad({ dev: false, esPanel: true });
    expect(h["Strict-Transport-Security"]).toMatch(/max-age=\d+/);
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["X-Robots-Tag"]).toContain("noindex");
    expect(cabecerasSeguridad({ dev: false, esPanel: false })["X-Robots-Tag"]).toBeUndefined();
  });
});

describe("cifrado AES-256-GCM", () => {
  it("cifra y descifra", () => {
    const paquete = cifrar("JBSWY3DPEHPK3PXP", CLAVE);
    expect(paquete).not.toContain("JBSWY3DPEHPK3PXP");
    expect(descifrar(paquete, CLAVE)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("detecta alteraciones", () => {
    const paquete = cifrar("secreto", CLAVE);
    const partes = paquete.split(".");
    partes[3] = Buffer.from("otro").toString("base64url");
    expect(() => descifrar(partes.join("."), CLAVE)).toThrow();
  });

  it("falla con otra clave", () => {
    expect(() => descifrar(cifrar("x", CLAVE), "f".repeat(64))).toThrow();
  });
});

describe("límite de solicitudes", () => {
  it("bloquea al pasar el máximo y se libera al terminar la ventana", async () => {
    let t = 0;
    const almacen = new AlmacenMemoria(() => t);
    const regla = { nombre: "prueba", maximo: 3, ventanaSeg: 60 };
    for (let i = 0; i < 3; i++) expect((await revisarLimite(almacen, regla, "ip")).permitido).toBe(true);
    const bloqueado = await revisarLimite(almacen, regla, "ip");
    expect(bloqueado.permitido).toBe(false);
    expect(bloqueado.reintentarEnSeg).toBe(60);
    t = 61_000;
    expect((await revisarLimite(almacen, regla, "ip")).permitido).toBe(true);
  });

  it("cada clave cuenta por separado", async () => {
    const almacen = new AlmacenMemoria();
    for (let i = 0; i < LIMITES.login.maximo; i++) await revisarLimite(almacen, LIMITES.login, "a");
    expect((await revisarLimite(almacen, LIMITES.login, "a")).permitido).toBe(false);
    expect((await revisarLimite(almacen, LIMITES.login, "b")).permitido).toBe(true);
  });
});

describe("CSRF", () => {
  const sitio = "https://media.vertexapp.org";

  it("acepta solo el origen propio", () => {
    expect(origenPermitido("https://media.vertexapp.org", sitio)).toBe(true);
    expect(origenPermitido("https://vertexapp.org", sitio)).toBe(false);
    expect(origenPermitido("https://evil.example", sitio)).toBe(false);
    expect(origenPermitido(null, sitio)).toBe(false);
    expect(origenPermitido("null", sitio)).toBe(false);
  });

  it("el token depende de la sesión", () => {
    const t = tokenCsrf("sesion-1", CLAVE);
    expect(tokenCsrfValido(t, "sesion-1", CLAVE)).toBe(true);
    expect(tokenCsrfValido(t, "sesion-2", CLAVE)).toBe(false);
    expect(tokenCsrfValido(undefined, "sesion-1", CLAVE)).toBe(false);
  });
});

describe("limpieza de HTML (XSS)", () => {
  const ataques = [
    `<script>alert(1)</script>`,
    `<img src=x onerror="alert(1)">`,
    `<a href="javascript:alert(1)">clic</a>`,
    `<iframe src="https://evil.example/x"></iframe>`,
    `<svg onload=alert(1)>`,
    `<p style="background:url(javascript:alert(1))">x</p>`,
    `<a href="data:text/html,<script>alert(1)</script>">x</a>`,
  ];

  it.each(ataques)("neutraliza %s", (html) => {
    const limpio = limpiarHtml(html);
    expect(limpio).not.toMatch(/<script|onerror|onload|javascript:|evil\.example|style=|data:text/i);
  });

  it("conserva el formato permitido y marca enlaces externos", () => {
    const limpio = limpiarHtml(`<h2>Título</h2><p><strong>Hola</strong> <a href="https://inegi.org.mx">INEGI</a></p>`);
    expect(limpio).toContain("<h2>Título</h2>");
    expect(limpio).toContain(`rel="noopener noreferrer"`);
  });

  it("permite videos de YouTube", () => {
    expect(limpiarHtml(`<iframe src="https://www.youtube-nocookie.com/embed/abc"></iframe>`)).toContain("youtube-nocookie");
  });

  it("soloTexto quita todas las etiquetas", () => {
    expect(soloTexto(`<b>Hola</b><script>x</script>`)).toBe("Hola");
  });

  it("el JSON-LD no puede cerrar la etiqueta script", () => {
    expect(jsonParaScript({ t: "</script><script>alert(1)</script>" })).not.toContain("</script>");
  });

  it("los registros nunca guardan secretos", () => {
    expect(quitarSecretos({ email: "a@b.mx", password: "x", tokenHash: "y", totpSecret: "z", rol: "ADMIN" })).toEqual({
      email: "a@b.mx",
      rol: "ADMIN",
    });
  });
});
