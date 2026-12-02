import "server-only";
import type { NodoTipTap } from "@/lib/notas/documento";
import { aLocalCdmx, formatearFechaHora } from "@/lib/fechas";
import { prisma } from "@/server/db";
import { urlVariante } from "@/server/media/servicio";
import { puede, puedeEditarNota } from "@/server/permisos";
import type { MediaInfo, NotaEditor, OpcionesEditor, PermisosEditor } from "@/components/editor/tipos";
import type { Media, Rol } from "@/generated/prisma/client";
import { rutaPublica } from "./servicio";
import { env } from "@/server/env";
import { leerAjuste } from "@/server/portal/sitio";

/** Datos que el panel le pasa al editor (solo lo necesario, sin secretos). */

export function mediaInfo(m: Media): MediaInfo {
  return {
    id: m.id,
    alt: m.alt,
    credito: m.credito,
    origen: m.origen,
    ancho: m.ancho,
    alto: m.alto,
    url: urlVariante(m.variantes, 800),
    pieDeFoto: m.pieDeFoto,
  };
}

export async function datosEditor(id: string, usuario: { id: string; rol: Rol }) {
  const n = await prisma.article.findFirst({
    where: { id, deletedAt: null },
    include: {
      tags: { select: { id: true } },
      imagen: true,
      seccion: { select: { slug: true } },
      autor: { select: { nombre: true } },
      polls: { where: { activa: true, deletedAt: null }, take: 1, orderBy: { createdAt: "desc" } },
      fuentes: {
        where: { deletedAt: null },
        orderBy: { createdAt: "asc" },
        include: { enfoque: { select: { enfoque: true, justificacion: true } } },
      },
    },
  });
  if (!n) return null;

  const [secciones, etiquetas, imagenes, nombreMedio] = await Promise.all([
    prisma.section.findMany({ where: { deletedAt: null, activa: true }, orderBy: { orden: "asc" }, select: { id: true, nombre: true } }),
    prisma.tag.findMany({ where: { deletedAt: null }, orderBy: { nombre: "asc" }, select: { id: true, nombre: true, tipo: true } }),
    prisma.media.findMany({ where: { deletedAt: null }, orderBy: { createdAt: "desc" }, take: 30 }),
    leerAjuste("nombreMedio").catch(() => null),
  ]);

  const nota: NotaEditor = {
    id: n.id,
    version: n.version,
    estado: n.estado,
    titular: n.titular,
    bajada: n.bajada ?? "",
    quePaso: n.quePaso ?? "",
    porQueImporta: n.porQueImporta ?? "",
    queSigue: n.queSigue ?? "",
    cuerpo: n.cuerpo as unknown as NodoTipTap,
    cobertura: n.cobertura,
    tipo: n.tipo,
    seccionId: n.seccionId,
    municipioId: n.municipioId,
    tagIds: n.tags.map((t) => t.id),
    imagen: n.imagen ? mediaInfo(n.imagen) : null,
    autorNombre: n.autor.nombre,
    rutaPublica: rutaPublica(n),
    programadaPara: n.programadaPara ? aLocalCdmx(n.programadaPara) : null,
    publicadaEnTexto: n.publicadaEn ? formatearFechaHora(n.publicadaEn) : null,
    motivoRetiro: n.motivoRetiro,
    impactoTabasco: n.impactoTabasco,
    impactoNacional: n.impactoNacional,
    gruposAfectados: n.gruposAfectados,
    queFaltaSaber: n.queFaltaSaber ?? "",
    bloques: Array.isArray(n.bloques) ? (n.bloques as unknown[]) : [],
    esBreve: n.esBreve,
    metodo: n.metodo ?? "",
    incluirEnHistorias: n.incluirEnHistorias,
    tituloCorto: n.tituloCorto ?? "",
    seoTitulo: n.seoTitulo ?? "",
    seoDescripcion: n.seoDescripcion ?? "",
    palabraClave: n.palabraClave ?? "",
    palabrasSecundarias: n.palabrasSecundarias,
    socialTitulo: n.socialTitulo ?? "",
    socialDescripcion: n.socialDescripcion ?? "",
    pregunta: n.polls[0]
      ? {
          pregunta: n.polls[0].pregunta,
          opciones: Array.isArray(n.polls[0].opciones) ? (n.polls[0].opciones as unknown[]).map(String) : [],
        }
      : null,
    fuentes: n.fuentes.map((f) => ({
      id: f.id,
      url: f.url,
      medio: f.medio,
      queDatoAporta: f.queDatoAporta ?? "",
      enfoque: f.enfoque?.enfoque ?? null,
      justificacion: f.enfoque?.justificacion ?? "",
    })),
  };
  const opciones: OpcionesEditor = {
    secciones,
    municipios: etiquetas.filter((t) => t.tipo === "MUNICIPIO").map(({ id: i, nombre }) => ({ id: i, nombre })),
    etiquetas,
    imagenes: imagenes.map(mediaInfo),
    sitio: env().SITE_URL.replace(/\/$/, ""),
    nombreMedio: typeof nombreMedio === "string" && nombreMedio.trim() ? nombreMedio.trim() : "Vertex",
  };
  const permisos: PermisosEditor = {
    editar: puedeEditarNota(usuario, n),
    publicar: puede(usuario.rol, "nota.publicar"),
    corregir: puede(usuario.rol, "nota.corregir"),
    crearEtiquetas: puede(usuario.rol, "etiquetas.administrar"),
  };
  return { nota, opciones, permisos, registro: n };
}
