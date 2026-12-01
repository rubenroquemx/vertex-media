import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TOTP, Secret } from "otpauth";
import { E2E } from "./preparar";

const totp = new TOTP({ secret: Secret.fromBase32(E2E.totp), digits: 6, period: 30, algorithm: "SHA1" });

/**
 * El servidor no acepta dos veces el mismo periodo de TOTP (13.1). Si otra prueba ya usó el periodo
 * actual, se usa el siguiente (el servidor tolera un periodo de diferencia). El último periodo usado
 * se guarda en un archivo porque Playwright reinicia el proceso después de una falla.
 */
const ARCHIVO_PERIODO = join(tmpdir(), "vertex-e2e-totp-periodo");
export async function codigoTotp(): Promise<string> {
  let ultimoPeriodo = 0;
  try {
    ultimoPeriodo = Number(readFileSync(ARCHIVO_PERIODO, "utf8")) || 0;
  } catch {}
  let periodo = Math.floor(Date.now() / 30_000);
  if (periodo <= ultimoPeriodo) periodo = ultimoPeriodo + 1;
  // El servidor solo tolera un periodo adelantado: si hace falta más, se espera.
  const esperaMs = (periodo - 1) * 30_000 - Date.now() + 1_000;
  if (esperaMs > 0) await new Promise((r) => setTimeout(r, esperaMs));
  writeFileSync(ARCHIVO_PERIODO, String(periodo));
  return totp.generate({ timestamp: periodo * 30_000 + 1_000 });
}

export async function entrar(page: Page, email: string, password: string, conTotp: boolean) {
  await page.goto("/admin/entrar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  if (conTotp) {
    await expect(page).toHaveURL(/\/admin\/entrar\/verificar/);
    await page.getByLabel("Código de verificación").fill(await codigoTotp());
    await page.getByRole("button", { name: "Verificar" }).click();
  }
  await expect(page).toHaveURL(/\/admin$/);
}

/** Revisa la página con axe-core contra WCAG 2.2 AA (SPEC 11 y 15). Regresa las fallas legibles. */
export async function fallasAxe(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return r.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`,
  );
}
