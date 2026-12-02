import { describe, expect, it, vi } from "vitest";
import { escaparXml, fechaCdmx, fechaRss, indiceSitemaps, rss, sitemapNoticias, sitemapUrls } from "@/lib/seo/xml";
import { textoRobots } from "@/lib/seo/robots";
import { claveIndexNow, cuerpoIndexNow, enviarIndexNow, ErrorIndexNow, type ColaIndexNow } from "@/lib/seo/indexnow";

describe("XML de sitemaps y RSS (12.3)", () => {
  it("escapa lo que rompería el XML y quita caracteres de control", () => {
    expect(escaparXml(`A & B <c> "d" 'e'\u0001`)).toBe("A &amp; B &lt;c&gt; &quot;d&quot; &apos;e&apos;");
  });

  it("fechas en ISO 8601 con el desfase de Ciudad de México", () => {
    expect(fechaCdmx("2026-12-02T18:30:00.000Z")).toBe("2026-12-02T12:30:00-06:00");
    expect(fechaRss("2026-12-02T18:30:00.000Z")).toBe("Wed, 02 Dec 2026 12:30:00 -0600");
  });

  it("sitemap de noticias con las etiquetas obligatorias de Google y máximo 1,000", () => {
    const notas = Array.from({ length: 1005 }, (_, i) => ({
      url: `https://media.vertexapp.org/congresos/nota-${i}`,
      titulo: `Nota ${i} & más`,
      publicadaEn: "2026-12-02T18:00:00.000Z",
    }));
    const xml = sitemapNoticias("Vertex", notas);
    expect(xml.match(/<url>/g)).toHaveLength(1000);
    expect(xml).toContain("<news:name>Vertex</news:name><news:language>es</news:language>");
    expect(xml).toContain("<news:publication_date>2026-12-02T12:00:00-06:00</news:publication_date>");
    expect(xml).toContain("<news:title>Nota 0 &amp; más</news:title>");
  });

  it("índice, urlset con imágenes y RSS válido", () => {
    expect(indiceSitemaps([{ url: "https://m.test/sitemap-news.xml" }])).toContain("<sitemap><loc>https://m.test/sitemap-news.xml</loc></sitemap>");
    const u = sitemapUrls([{ url: "https://m.test/a", imagenes: [{ url: "https://m.test/media/x.webp" }] }]);
    expect(u).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(u).toContain("<image:image><image:loc>https://m.test/media/x.webp</image:loc></image:image>");
    const r = rss({ titulo: "Vertex", url: "https://m.test/", feedUrl: "https://m.test/rss.xml", descripcion: "D" }, [
      {
        url: "https://m.test/congresos/a",
        titulo: "Título <b>",
        descripcion: null,
        publicadaEn: "2026-12-02T18:00:00.000Z",
        autor: "Ana",
        categoria: "Congresos",
        imagen: { url: "https://m.test/media/a.webp", ancho: 1200, alto: 675 },
      },
    ]);
    expect(r).toContain('<atom:link href="https://m.test/rss.xml" rel="self" type="application/rss+xml"/>');
    expect(r).toContain("<title>Título &lt;b&gt;</title>");
    expect(r).toContain('<guid isPermaLink="true">https://m.test/congresos/a</guid>');
    expect(r).toContain('<media:content url="https://m.test/media/a.webp" medium="image" width="1200" height="675"/>');
  });
});

describe("robots.txt (12.3, 15)", () => {
  it("bloquea el panel, la API y la búsqueda, y enlaza los sitemaps", () => {
    const t = textoRobots("https://media.vertexapp.org/");
    expect(t).toContain("Disallow: /admin\n");
    expect(t).toContain("Disallow: /api/\n");
    expect(t).toContain("Disallow: /buscar\n");
    expect(t).toContain("Sitemap: https://media.vertexapp.org/sitemap.xml");
    expect(t).toContain("Sitemap: https://media.vertexapp.org/sitemap-news.xml");
  });
});

describe("IndexNow (14.4)", () => {
  const cola = (inicial: string[]): ColaIndexNow & { datos: Set<string> } => {
    const datos = new Set(inicial);
    return {
      datos,
      agregar: async (u) => void u.forEach((x) => datos.add(x)),
      sacar: async () => {
        const l = [...datos];
        datos.clear();
        return l;
      },
    };
  };

  it("la clave es estable y sale del secreto si no hay INDEXNOW_KEY", () => {
    expect(claveIndexNow({ secreto: "a".repeat(64) })).toMatch(/^[0-9a-f]{32}$/);
    expect(claveIndexNow({ secreto: "a".repeat(64) })).toBe(claveIndexNow({ secreto: "a".repeat(64) }));
    expect(claveIndexNow({ clave: "mi-clave-123", secreto: "x" })).toBe("mi-clave-123");
  });

  it("solo manda direcciones del propio portal, sin repetir, con keyLocation en la raíz", () => {
    const c = cuerpoIndexNow("https://media.vertexapp.org", "k", [
      "https://media.vertexapp.org/a/b",
      "https://media.vertexapp.org/a/b",
      "https://otro.com/x",
    ]);
    expect(c).toEqual({ host: "media.vertexapp.org", key: "k", keyLocation: "https://media.vertexapp.org/indexnow.txt", urlList: ["https://media.vertexapp.org/a/b"] });
  });

  it("envía lo pendiente; con 429 o falla de red lo devuelve a la cola y avisa", async () => {
    const ok = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    const c1 = cola(["https://media.vertexapp.org/a/b"]);
    expect(await enviarIndexNow({ cola: c1, sitio: "https://media.vertexapp.org", clave: "k", fetch: ok })).toEqual({ enviadas: 1, estado: 202 });
    expect(JSON.parse(ok.mock.calls[0]![1].body).urlList).toEqual(["https://media.vertexapp.org/a/b"]);

    const c2 = cola(["https://media.vertexapp.org/a/b"]);
    const limitado = vi.fn().mockResolvedValue(new Response(null, { status: 429 }));
    await expect(enviarIndexNow({ cola: c2, sitio: "https://media.vertexapp.org", clave: "k", fetch: limitado })).rejects.toBeInstanceOf(ErrorIndexNow);
    expect([...c2.datos]).toEqual(["https://media.vertexapp.org/a/b"]);

    const c3 = cola(["https://media.vertexapp.org/a/b"]);
    const invalida = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
    await expect(enviarIndexNow({ cola: c3, sitio: "https://media.vertexapp.org", clave: "k", fetch: invalida })).rejects.toThrow("403");
    expect(c3.datos.size).toBe(0);
  });

  it("en localhost no avisa a nadie", async () => {
    const f = vi.fn();
    expect(await enviarIndexNow({ cola: cola(["http://localhost:3000/a/b"]), sitio: "http://localhost:3000", clave: "k", fetch: f })).toEqual({ enviadas: 0, estado: null });
    expect(f).not.toHaveBeenCalled();
  });
});
