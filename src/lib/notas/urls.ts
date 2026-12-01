/**
 * Validación de URLs que vienen del cuerpo de una nota (13.1). Lo que no pasa no se dibuja.
 */

export function enlaceSeguro(url: unknown): string | null {
  if (typeof url !== "string" || url.length > 2000) return null;
  if (/^\/(?!\/)/.test(url)) return url; // ruta interna, no "//dominio"
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Convierte la URL de un video en la URL de incrustación permitida por la CSP, o null. */
export function urlIncrustacion(url: unknown): { src: string; plataforma: "YouTube" | "X" | "Facebook" } | null {
  if (typeof url !== "string") return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtube.com" || host === "youtu.be") {
    const idVideo = host === "youtu.be" ? u.pathname.slice(1) : (u.searchParams.get("v") ?? u.pathname.split("/").pop());
    if (!idVideo || !/^[\w-]{6,20}$/.test(idVideo)) return null;
    return { src: `https://www.youtube-nocookie.com/embed/${idVideo}`, plataforma: "YouTube" };
  }
  if (host === "x.com" || host === "twitter.com") {
    const m = /^\/[\w]{1,15}\/status\/(\d{5,25})/.exec(u.pathname);
    if (!m) return null;
    return { src: `https://platform.twitter.com/embed/Tweet.html?id=${m[1]}`, plataforma: "X" };
  }
  if (host === "facebook.com") {
    return {
      src: `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(u.toString())}&show_text=true`,
      plataforma: "Facebook",
    };
  }
  return null;
}
