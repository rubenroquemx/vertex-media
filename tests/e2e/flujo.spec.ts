import { expect, test, type Page } from "@playwright/test";
import { TOTP, Secret } from "otpauth";
import sharp from "sharp";
import { E2E } from "./preparar";

/**
 * Flujo completo de la Fase 1 (SPEC 15): entrar con doble factor → crear nota → enviar a revisión →
 * publicar → verla pública → corrección → /correcciones → retirar (410). Y los permisos del REDACTOR.
 * Requiere la app corriendo con Redis y una base de pruebas preparada (ver CLAUDE.md).
 */

test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "escritorio", "El flujo completo corre en escritorio");
});

const totp = new TOTP({ secret: Secret.fromBase32(E2E.totp), digits: 6, period: 30, algorithm: "SHA1" });

async function entrar(page: Page, email: string, password: string, conTotp: boolean) {
  await page.goto("/admin/entrar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  if (conTotp) {
    await expect(page).toHaveURL(/\/admin\/entrar\/verificar/);
    await page.getByLabel("Código de verificación").fill(totp.generate());
    await page.getByRole("button", { name: "Verificar" }).click();
  }
  await expect(page).toHaveURL(/\/admin$/);
}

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
  await expect(page.getByRole("alert")).toContainText("Correo o contraseña incorrectos");
});

test("ADMIN: crear, publicar, corregir y retirar una nota", async ({ page, request }) => {
  await entrar(page, E2E.admin.email, E2E.admin.password, true);

  await page.goto("/admin/notas");
  await page.getByRole("button", { name: "Nueva nota" }).click();
  await expect(page).toHaveURL(/\/admin\/notas\/[0-9a-f-]{36}$/);

  await page.getByLabel("Titular").fill("El Congreso de Tabasco aprueba la reforma electoral");
  await page.getByLabel("Bajada").fill("La votación fue de 25 a 10 en el pleno.");
  await page.getByLabel("Qué pasó").fill("El pleno aprobó la reforma.");
  await page.getByLabel("Por qué importa").fill("Cambia las reglas para 2027.");
  await page.getByLabel("Qué sigue").fill("Se publicará en el Periódico Oficial.");
  await page.getByRole("textbox", { name: "Cuerpo de la nota" }).click();
  await page.keyboard.type("El pleno del Congreso aprobó la reforma con 25 votos a favor y 10 en contra.");

  await page.getByLabel("Cobertura").selectOption("TABASCO");
  await page.getByLabel("Sección").selectOption({ label: "Congresos" });
  await page.getByLabel("Tipo de contenido").selectOption("INFORMACION");
  await page.getByLabel("Congreso de Tabasco").check();

  // Imagen de 1600 px generada para la prueba
  const imagen = await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#1f5662" } }).jpeg().toBuffer();
  await page.getByText("Subir una imagen nueva").click();
  await page.getByLabel("Archivo").setInputFiles({ name: "pleno.jpg", mimeType: "image/jpeg", buffer: imagen });
  await page.getByLabel("Texto alternativo").fill("Pleno del Congreso de Tabasco durante la votación");
  await page.getByLabel("Crédito").fill("Foto: Vertex");
  await page.getByRole("button", { name: "Subir imagen" }).click();
  await expect(page.getByText("1600 px").first()).toBeVisible();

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
  expect(await publica.text()).toContain("El Congreso de Tabasco aprueba la reforma electoral");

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

test("REDACTOR: no ve Publicar ni las pantallas de administración", async ({ page }) => {
  await entrar(page, E2E.redactor.email, E2E.redactor.password, false);
  await page.goto("/admin/notas");
  await page.getByRole("button", { name: "Nueva nota" }).click();
  await expect(page).toHaveURL(/\/admin\/notas\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("button", { name: "Enviar a revisión" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Publicar/ })).toHaveCount(0);

  for (const ruta of ["/admin/usuarios", "/admin/auditoria", "/admin/secciones", "/admin/estado"]) {
    const r = await page.goto(ruta);
    expect(r?.status(), ruta).toBe(404);
  }
});
