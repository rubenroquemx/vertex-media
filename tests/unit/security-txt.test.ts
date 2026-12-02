import { describe, expect, it } from "vitest";
import { textoSecurityTxt } from "@/lib/security-txt";

describe("security.txt (RFC 9116)", () => {
  const ahora = new Date("2026-12-02T15:00:00Z");

  it("lleva Contact, Expires a menos de un año y Canonical", () => {
    const t = textoSecurityTxt({ sitio: "https://media.vertexapp.org/", correo: "media@vertexapp.org", ahora });
    expect(t).toContain("Contact: mailto:media@vertexapp.org");
    expect(t).toContain("Canonical: https://media.vertexapp.org/.well-known/security.txt");
    const vence = new Date(/Expires: (\S+)/.exec(t)?.[1] ?? "");
    const dias = (vence.getTime() - ahora.getTime()) / 86_400_000;
    expect(dias).toBeGreaterThan(170);
    expect(dias).toBeLessThan(365);
  });

  it("sin correo, el contacto es la página de contacto", () => {
    const t = textoSecurityTxt({ sitio: "https://media.vertexapp.org", correo: null, ahora });
    expect(t).toContain("Contact: https://media.vertexapp.org/contacto");
  });
});
