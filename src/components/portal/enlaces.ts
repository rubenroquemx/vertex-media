/** Páginas que arma el sistema: siempre existen (las demás solo se enlazan si ya están publicadas). */
export const SIEMPRE = new Set(["/correcciones", "/equipo"]);

/** Enlaces fijos del pie (SPEC 14.1: las páginas de transparencia van en el pie de todas las páginas). */
export const ENLACES_PIE: Array<{ titulo: string; enlaces: Array<{ href: string; texto: string }> }> = [
  {
    titulo: "Transparencia",
    enlaces: [
      { href: "/politica-editorial", texto: "Política editorial" },
      { href: "/como-verificamos", texto: "Cómo verificamos" },
      { href: "/como-medimos", texto: "Cómo medimos la cobertura" },
      { href: "/correcciones", texto: "Correcciones y aclaraciones" },
    ],
  },
  {
    titulo: "El medio",
    enlaces: [
      { href: "/quienes-somos", texto: "Quiénes somos" },
      { href: "/equipo", texto: "Equipo" },
      { href: "/contacto", texto: "Contacto" },
      { href: "/publicidad", texto: "Publicidad" },
    ],
  },
  {
    titulo: "Legal",
    enlaces: [
      { href: "/aviso-de-privacidad", texto: "Aviso de privacidad" },
      { href: "/terminos-y-condiciones", texto: "Términos y condiciones" },
      { href: "/cookies", texto: "Política de cookies" },
    ],
  },
];
