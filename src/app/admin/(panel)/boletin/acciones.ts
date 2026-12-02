"use server";

import { redirect } from "next/navigation";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { exigir } from "@/server/permisos";
import { contextoBoletin } from "@/server/boletin/contexto";
import { armarSintesis, notasDelPeriodo, tokenBajaDe } from "@/server/boletin/servicio";

/** Manda al ADMIN una prueba del boletín de mañana con lo publicado en las últimas 24 horas. */
export async function enviarPrueba(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "boletin.ver");
  const ctx = await contextoBoletin();
  const ahora = new Date();
  const notas = await notasDelPeriodo(ctx.db, new Date(ahora.getTime() - 86_400_000), ahora);
  const temas = await ctx.db.tag.findMany({ where: { deletedAt: null }, select: { slug: true, nombre: true } });
  const correo = armarSintesis(
    ctx,
    { coberturas: ["TABASCO", "NACIONAL"], temas: [] },
    notas,
    ahora,
    tokenBajaDe(ctx.secreto, "prueba"),
    new Map(temas.map((t) => [t.slug, t.nombre])),
  );
  if (!correo) redirect("/admin/boletin?prueba=vacio");
  const ok = await ctx.enviar({ para: s.usuario.email, asunto: `[Prueba] ${correo.asunto}`, texto: correo.texto });
  redirect(`/admin/boletin?prueba=${ok ? "ok" : "error"}`);
}
