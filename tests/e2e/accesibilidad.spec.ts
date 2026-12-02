import { expect, test } from "@playwright/test";
import { E2E } from "./preparar";
import { codigoTotp, fallasAxe } from "./ayuda";

/**
 * Accesibilidad (SPEC 11 y 15): 0 errores de axe-core en las páginas públicas y el panel,
 * y el panel usable solo con teclado (foco visible, "Saltar al contenido", entrar sin ratón).
 */

test.describe.configure({ mode: "serial" });

const publicas = [
  "/",
  "/correcciones",
  "/admin/entrar",
  "/admin/recuperar",
  // Fase 2: listados del portal
  "/nacional",
  "/tabasco",
  "/tabasco/centro",
  "/congresos",
  "/tema",
  "/tema/congreso-de-tabasco",
  "/autor/admin-e2e",
  "/equipo",
  "/buscar?q=reforma",
  "/boletin",
  "/boletin/gracias",
  "/boletin/confirmar?token=prueba-de-accesibilidad-123456",
  "/boletin/confirmar?listo=1",
  "/boletin/baja?token=prueba-de-accesibilidad-123456",
];

for (const ruta of publicas) {
  test(`axe sin errores en ${ruta}`, async ({ page }) => {
    await page.goto(ruta);
    expect(await fallasAxe(page)).toEqual([]);
  });
}

test.describe("panel", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "escritorio", "El recorrido del panel corre en escritorio");
  });

  test.setTimeout(120_000);

  test("entrar solo con teclado y revisar cada pantalla con axe", async ({ page }) => {
    // Entrar sin ratón: Tab hasta los campos y Enter para enviar.
    await page.goto("/admin/entrar");
    const correo = page.getByLabel("Correo");
    for (let i = 0; i < 10 && !(await correo.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press("Tab");
    }
    await expect(correo).toBeFocused();
    await expect(correo).toHaveCSS("outline-style", /solid|auto/);
    await page.keyboard.type(E2E.admin.email);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Contraseña")).toBeFocused();
    await page.keyboard.type(E2E.admin.password);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/admin\/entrar\/verificar/);
    expect(await fallasAxe(page)).toEqual([]);
    await page.getByLabel("Código de verificación").focus();
    await page.keyboard.type(await codigoTotp());
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/admin$/);

    // Con la página recién cargada, "Saltar al contenido" es lo primero que recibe el foco.
    await page.reload();
    await page.keyboard.press("Tab");
    const saltar = page.getByRole("link", { name: "Saltar al contenido" });
    await expect(saltar).toBeFocused();
    await expect(saltar).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#/);

    const pantallas = [
      "/admin",
      "/admin/notas",
      "/admin/usuarios",
      "/admin/cuenta",
      "/admin/etiquetas",
      "/admin/portada",
      "/admin/fototeca",
      "/admin/historias",
      "/admin/boletin",
      "/admin/paginas",
      "/admin/paginas/aviso-de-privacidad",
      "/admin/ajustes",
      "/admin/glosario",
      "/admin/publicidad",
      "/admin/avisos",
      "/admin/secciones",
      "/admin/auditoria",
      "/admin/estado",
    ];
    for (const ruta of pantallas) {
      await page.goto(ruta);
      expect(await fallasAxe(page), ruta).toEqual([]);
    }

    // Editor, historial y vista previa de una nota nueva.
    await page.goto("/admin/notas");
    await page.getByRole("button", { name: "Nueva nota", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/notas\/[0-9a-f-]{36}$/);
    const editor = page.url();
    expect(await fallasAxe(page), "editor").toEqual([]);
    await page.goto(`${editor}/historial`);
    expect(await fallasAxe(page), "historial").toEqual([]);
    await page.goto(editor.replace("/admin/notas/", "/admin/vista-previa/"));
    expect(await fallasAxe(page), "vista previa").toEqual([]);
  });
});
