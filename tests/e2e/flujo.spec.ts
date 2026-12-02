import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { E2E } from "./preparar";
import { entrar, fallasAxe } from "./ayuda";

/**
 * Flujo completo de la Fase 1 (SPEC 15): entrar con doble factor → crear nota → enviar a revisión →
 * publicar → verla pública → corrección → /correcciones → retirar (410). Y los permisos del REDACTOR.
 * Requiere la app corriendo con Redis y una base de pruebas preparada (ver CLAUDE.md).
 */

test.describe.configure({ mode: "serial", timeout: 120_000 });
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "escritorio", "El flujo completo corre en escritorio");
});

let rutaNota = "";

test("cabeceras de seguridad y /admin fuera de buscadores", async ({ request }) => {
  const r = await request.get("/admin/entrar");
  const h = r.headers();
  expect(h["content-security-policy"]).toContain("nonce-");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-robots-tag"]).toContain("noindex");
  const salud = await request.get("/api/salud");
  expect(salud.status()).toBe(200);
});

test("un error de acceso no revela si el correo existe", async ({ page }) => {
  await page.goto("/admin/entrar");
  await page.getByLabel("Correo").fill("nadie@vertex.test");
  await page.getByLabel("Contraseña").fill("lo que sea de prueba");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Correo o contraseña incorrectos" })).toBeVisible();
});

test("un lector se suscribe al boletín desde la portada (sin revelar si el correo existe)", async ({ page }) => {
  await page.goto("/");
  const boletin = page.getByRole("region", { name: "La síntesis política de las 7:00" });
  await boletin.getByLabel("Correo electrónico").fill("lectora-e2e@vertex.test");
  // El formulario rechaza envíos de menos de 2.5 s (antispam, 13.1).
  await page.waitForTimeout(2600);
  await boletin.getByRole("button", { name: "Suscribirme" }).click();
  await expect(boletin.getByRole("status")).toHaveText(/Revisa tu correo/);
});

test("al confirmar el boletín se agradece y se vuelve al inicio (o se queda si el lector lo pide)", async ({ page }) => {
  await page.goto("/boletin/confirmar?listo=1");
  await expect(page.getByRole("heading", { name: "¡Gracias por suscribirte!" })).toBeVisible();
  await page.getByRole("button", { name: "Quedarme aquí" }).click();
  await page.waitForTimeout(7000);
  await expect(page).toHaveURL(/\/boletin\/confirmar\?listo=1$/);

  await page.goto("/boletin/confirmar?listo=1");
  await expect(page.getByText(/Te llevamos al inicio en \d+ segundos?/)).toBeVisible();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 10_000 });
});

test("ADMIN: crear, publicar, corregir y retirar una nota", async ({ page, request }) => {
  await entrar(page, E2E.admin.email, E2E.admin.password, true);

  await page.goto("/admin/notas");
  await page.getByRole("button", { name: "Nueva nota", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/notas\/[0-9a-f-]{36}$/);

  await page.getByLabel("Titular").fill("El Congreso de Tabasco aprueba la reforma electoral");
  await page.getByLabel("Bajada").fill("La votación fue de 25 a 10 en el pleno.");
  await page.getByLabel("Qué pasó").fill("El pleno aprobó la reforma.");
  await page.getByLabel("Por qué te importa").fill("Cambia las reglas para 2027.");
  await page.getByLabel("Qué sigue").fill("Se publicará en el Periódico Oficial.");
  await page.getByRole("textbox", { name: "Cuerpo de la nota" }).click();
  await page.keyboard.type("El pleno del Congreso aprobó la reforma con 25 votos a favor y 10 en contra.");
  // Un subtítulo H2: sus atributos deben llegar bien al servidor (D64).
  await page.keyboard.press("Enter");
  await page.keyboard.type("Lo que sigue en el Congreso");
  await page.getByRole("button", { name: "Subtítulo H2" }).click();
  await expect(page.getByRole("textbox", { name: "Cuerpo de la nota" }).locator("h2")).toHaveText("Lo que sigue en el Congreso");

  // Fase 2: un bloque infográfico (obligatorio en Información) y, con un texto corto, la marca de Breve.
  await page.getByLabel("Agregar bloque").selectOption("puntosClave");
  await page.getByRole("button", { name: "Agregar", exact: true }).click();
  await page.getByLabel("Punto 1", { exact: true }).fill("La reforma se aprobó 25 a 10");
  await page.getByLabel("Punto 2", { exact: true }).fill("Cambia las reglas para 2027");
  await page.getByLabel("Punto 3", { exact: true }).fill("Falta su publicación oficial");
  await expect(page.getByRole("region", { name: "Bloques infográficos" }).getByText("Cambia las reglas para 2027")).toBeVisible();
  await page.getByRole("checkbox", { name: /Breve \(menos de/ }).check();
  await page.getByRole("checkbox", { name: "Incluir en historias del día" }).check();
  await page.getByLabel("Titular corto para la historia").fill("Aprueban la reforma electoral");

  await page.getByLabel("Cobertura").selectOption("TABASCO");
  await page.getByLabel("Sección").selectOption({ label: "Congresos" });
  await page.getByLabel("Tipo de contenido").selectOption("INFORMACION");
  // Etiquetas: elegir una existente y crear una nueva desde el editor
  await page.getByLabel("Agregar etiqueta").fill("congreso");
  await page.getByRole("button", { name: "Congreso de Tabasco", exact: true }).click();
  await page.getByLabel("Agregar etiqueta").fill("Reforma electoral");
  await page.getByLabel("Agregar etiqueta").press("Enter");
  await expect(page.getByRole("button", { name: "Quitar etiqueta Reforma electoral" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Quitar etiqueta Congreso de Tabasco" })).toBeVisible();
  // Se quita con su botón ×.
  await page.getByRole("button", { name: "Quitar etiqueta Reforma electoral" }).click();
  await expect(page.getByRole("button", { name: "Quitar etiqueta Reforma electoral" })).toHaveCount(0);

  // Imagen de 1600 px generada para la prueba
  const imagen = await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#1f5662" } }).jpeg().toBuffer();
  // La foto se sube al elegirla, sin botón; luego se llenan sus datos.
  await page.getByLabel("Subir foto").setInputFiles({ name: "pleno.jpg", mimeType: "image/jpeg", buffer: imagen });
  await expect(page.getByText("1600 × 900 px")).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Texto alternativo", { exact: true }).fill("Pleno del Congreso de Tabasco durante la votación");
  await page.getByLabel("Crédito").fill("Foto: Vertex");
  await page.getByLabel("Crédito").press("Tab");
  await expect(page.getByText("Datos de la foto guardados.")).toBeVisible();

  // SEO (12.2): sin palabra clave, el semáforo está en rojo y bloquea Publicar.
  const seo = page.getByRole("region", { name: "SEO" });
  await expect(seo.getByRole("listitem").filter({ hasText: "Palabra clave principal" })).toContainText("Bloquea");
  await seo.getByLabel("Palabra clave principal").fill("reforma electoral Tabasco");
  await seo.getByLabel("Palabras clave secundarias").fill("Congreso, qué cambia");
  await seo.getByLabel("Meta descripción").fill("El Congreso de Tabasco aprobó la reforma electoral con 25 votos a favor y 10 en contra.");
  await expect(seo.getByRole("listitem").filter({ hasText: "Palabra clave principal" })).toContainText("Bien");
  await expect(seo.getByLabel("Vista previa en Google")).toContainText("El Congreso de Tabasco aprobó la reforma electoral");

  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Guardado." })).toBeVisible();

  await page.getByRole("button", { name: "Enviar a revisión" }).click();
  await expect(page.getByText("En revisión").first()).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Publicar ahora" }).click();
  await expect(page.getByText("Publicada", { exact: true }).first()).toBeVisible();

  const enlace = page.getByRole("link", { name: /Ver en el portal/ });
  rutaNota = (await enlace.getAttribute("href"))!;
  expect(rutaNota).toBe("/congresos/congreso-tabasco-aprueba-reforma-electoral");

  const publica = await request.get(rutaNota);
  expect(publica.status()).toBe(200);
  const html = await publica.text();
  expect(html).toContain("El Congreso de Tabasco aprueba la reforma electoral");
  expect(html).toContain("La lectura de Vertex");
  expect(html).toMatch(/<h2[^>]*>(<span>)?Lo que sigue en el Congreso/);
  expect(html).toContain("Cambia las reglas para 2027");
  // Etiquetas para redes (14.3)
  expect(html).toContain('property="og:type" content="article"');
  // Datos estructurados (12.3): NewsArticle y migas, con el nonce de la CSP.
  expect(html).toMatch(/<script type="application\/ld\+json" nonce="[^"]+">[^<]*"@type":"NewsArticle"/);
  expect(html).toContain('"@type":"BreadcrumbList"');
  // Sitemaps y RSS (12.3): la nota recién publicada aparece (es Breve: fuera del sitemap de noticias, 10.5).
  const conRuta = (t: string) => t.includes(`${rutaNota}<`);
  expect(conRuta(await (await request.get("/sitemap-news.xml")).text())).toBe(false);
  const indice = await (await request.get("/sitemap.xml")).text();
  const mes = /\/sitemaps\/notas-\d{4}-\d{2}\.xml/.exec(indice)?.[0];
  expect(mes).toBeTruthy();
  expect(conRuta(await (await request.get(mes!)).text())).toBe(true);
  expect(conRuta(await (await request.get("/rss/tabasco.xml")).text())).toBe(true);
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /admin");
  // La meta descripción escrita en el panel SEO.
  expect(html).toContain('name="description" content="El Congreso de Tabasco aprobó la reforma electoral con 25 votos');

  // La nota pública sin errores de accesibilidad (SPEC 15)
  const vista = await page.context().newPage();
  // La CSP con nonce no debe bloquear nada de la nota (13.1): ni scripts ni estilos en línea.
  const bloqueos: string[] = [];
  vista.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy/.test(m.text())) bloqueos.push(m.text());
  });
  await vista.goto(rutaNota);
  expect(await fallasAxe(vista)).toEqual([]);
  expect(bloqueos).toEqual([]);
  await vista.close();

  // Portada (SPEC 10): el editor elige la principal y activa la franja En vivo.
  const editor = page.url();
  await page.goto("/admin/portada");
  const principal = page.getByLabel("Nota", { exact: true });
  const valor = await principal.locator("option", { hasText: "El Congreso de Tabasco aprueba la reforma electoral" }).getAttribute("value");
  await principal.selectOption(valor!);
  await page.getByLabel("Mostrar la franja En vivo").check();
  await page.getByLabel("Qué está pasando").fill("Sesión del Congreso: votación en curso");
  await page.getByRole("button", { name: "Guardar portada" }).click();
  await expect(page.getByText("Portada guardada.")).toBeVisible();
  const portada = await (await request.get("/")).text();
  expect(portada).toContain("Sesión del Congreso: votación en curso");
  expect(portada).toContain("El Congreso de Tabasco aprueba la reforma electoral");
  // Historias del día (10.2): la nota aparece como tarjeta; el visor es accesible y se cierra con Esc.
  const lector = await page.context().newPage();
  // Con "reducir movimiento" no avanza sola: la prueba no depende del reloj de 6 s.
  await lector.emulateMedia({ reducedMotion: "reduce" });
  await lector.goto("/");
  await lector.getByRole("button", { name: /^Hoy en Tabasco: 1 tarjeta/ }).click();
  await expect(lector.getByRole("dialog", { name: "Historias: Hoy en Tabasco" })).toBeVisible();
  await expect(lector.getByText("Aprueban la reforma electoral", { exact: true })).toBeVisible();
  expect(await fallasAxe(lector)).toEqual([]);
  await lector.keyboard.press("Escape");
  await expect(lector.getByRole("dialog")).toHaveCount(0);
  await expect(lector.getByRole("button", { name: /^Hoy en Tabasco: 1 tarjeta, ya vista/ })).toBeFocused();
  await lector.close();
  await page.goto(editor);

  // Corrección pública
  await page.getByLabel("Bajada").fill("La votación fue de 24 a 11 en el pleno.");
  await page.getByLabel(/Corrección pública/).check();
  await page.getByLabel("Qué se corrigió").fill("La votación fue de 24 a 11, no de 25 a 10.");
  await page.getByRole("button", { name: "Guardar y publicar cambios" }).click();
  await expect(page.getByText("Cambios publicados.")).toBeVisible();

  const correcciones = await request.get("/correcciones");
  expect(await correcciones.text()).toContain("La votación fue de 24 a 11, no de 25 a 10.");
  expect(await (await request.get(rutaNota)).text()).toContain("Ver cambios");

  // Retirar → 410
  await page.reload();
  await page.getByText("Retirar nota").click();
  await page.getByLabel("Motivo del retiro").fill("Prueba de retiro");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Retirar", exact: true }).click();
  await expect(page.getByText("Retirada", { exact: true }).first()).toBeVisible();
  expect((await request.get(rutaNota)).status()).toBe(410);
});

test("ADMIN: programar una nota a una hora futura", async ({ page }) => {
  await entrar(page, E2E.admin.email, E2E.admin.password, true);
  await page.goto("/admin/notas");
  await page.getByRole("button", { name: "Nueva nota", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/notas\/[0-9a-f-]{36}$/);

  await page.getByLabel("Titular").fill("El Cabildo de Centro sesiona el viernes");
  await page.getByLabel("Bajada").fill("Se discutirá el presupuesto municipal.");
  await page.getByLabel("Qué pasó").fill("Se convocó a sesión.");
  await page.getByLabel("Por qué te importa").fill("Define el gasto del año.");
  await page.getByLabel("Qué sigue").fill("La votación del viernes.");
  await page.getByRole("textbox", { name: "Cuerpo de la nota" }).click();
  await page.keyboard.type("El Cabildo sesionará el viernes para revisar el presupuesto.");
  await page.getByLabel("Agregar bloque").selectOption("proceso");
  await page.getByRole("button", { name: "Agregar", exact: true }).click();
  await page.getByLabel("Título del bloque").fill("Presupuesto municipal");
  await page.getByRole("checkbox", { name: /Breve \(menos de/ }).check();
  await page.getByLabel("Cobertura").selectOption("TABASCO");
  await page.getByLabel("Sección").selectOption({ label: "Congresos" });
  await page.getByLabel("Tipo de contenido").selectOption("INFORMACION");
  await page.getByLabel("Agregar etiqueta").fill("Congreso de Tabasco");
  await page.getByLabel("Agregar etiqueta").press("Enter");

  // Reusar la foto que ya se subió en la prueba anterior.
  // Reusar la foto desde la fototeca (12.6): "Cambiar imagen" → Fototeca.
  await page.getByText("Cambiar imagen: fototeca, Commons o tarjeta").click();
  await page.getByRole("button", { name: "Fototeca", exact: true }).click();
  await page.getByRole("button", { name: /Usar foto: Pleno del Congreso/ }).first().click();
  await expect(page.getByText("1600 × 900 px")).toBeVisible();
  await page.getByLabel("Palabra clave principal").fill("Cabildo de Centro presupuesto");

  const enCinco = new Date(Date.now() + 5 * 60_000)
    .toLocaleString("sv-SE", { timeZone: "America/Mexico_City" })
    .slice(0, 16)
    .replace(" ", "T");
  await page.getByLabel("Programar para").fill(enCinco);
  await page.getByRole("button", { name: "Programar", exact: true }).click();
  await expect(page.getByText("Programada", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancelar programación" })).toBeVisible();
});

test("ADMIN: páginas legales: no se publica con [FALTA]; la política editorial sí y aparece en el pie", async ({ page, request }) => {
  await entrar(page, E2E.admin.email, E2E.admin.password, true);
  await page.goto("/admin/paginas/aviso-de-privacidad");
  await expect(page.getByText(/Faltan datos antes de publicar/)).toBeVisible();
  await page.getByRole("checkbox", { name: /Publicada/ }).check();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "No se puede publicar" })).toBeVisible();
  expect((await request.get("/aviso-de-privacidad")).status()).toBe(404);

  await page.goto("/admin/paginas/politica-editorial");
  await page.getByRole("checkbox", { name: /Publicada/ }).check();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText("Guardada y publicada.")).toBeVisible();
  const lector = await page.context().newPage();
  await lector.goto("/politica-editorial");
  await expect(lector.getByRole("heading", { level: 1, name: "Política editorial" })).toBeVisible();
  await expect(lector.getByRole("contentinfo").getByRole("link", { name: "Política editorial" })).toBeVisible();
  expect(await fallasAxe(lector)).toEqual([]);
  await lector.close();
});

test("REDACTOR: no ve Publicar ni las pantallas de administración", async ({ page }) => {
  await entrar(page, E2E.redactor.email, E2E.redactor.password, false);
  await page.goto("/admin/notas");
  await page.getByRole("button", { name: "Nueva nota", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/notas\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("button", { name: "Enviar a revisión" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Publicar/ })).toHaveCount(0);

  // Arrastrar y soltar una foto la sube sola.
  const archivo = await page.evaluateHandle(async () => {
    const lienzo = document.createElement("canvas");
    lienzo.width = 1300;
    lienzo.height = 700;
    const blob = await new Promise<Blob>((r) => lienzo.toBlob((b) => r(b!), "image/png"));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "soltada.png", { type: "image/png" }));
    return dt;
  });
  await page.getByText("Arrastra una foto aquí").dispatchEvent("drop", { dataTransfer: archivo });
  await expect(page.getByText("1300 × 700 px")).toBeVisible({ timeout: 30_000 });

  // El REDACTOR no crea etiquetas nuevas ni ve las pantallas de administración en el menú.
  await page.getByLabel("Agregar etiqueta").fill("Tema inexistente");
  await expect(page.getByRole("button", { name: /Crear etiqueta/ })).toHaveCount(0);
  const menu = page.getByRole("navigation", { name: "Panel" });
  await expect(menu.getByRole("link", { name: "Notas" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Usuarios" })).toHaveCount(0);

  for (const ruta of ["/admin/usuarios", "/admin/auditoria", "/admin/secciones", "/admin/estado"]) {
    const r = await page.goto(ruta);
    expect(r?.status(), ruta).toBe(404);
  }
});
