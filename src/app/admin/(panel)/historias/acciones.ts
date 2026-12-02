"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { verificarCsrf } from "@/server/auth/sesion-actual";
import { prisma } from "@/server/db";
import { exigir } from "@/server/permisos";
import { invalidarPortal } from "@/server/portal/cache";
import { fijarEsencial, moverTarjeta, quitarTarjeta } from "@/server/historias-sync";

/** Historias del día (10.2): reordenar, quitar y fijar "Lo esencial hoy". EDITOR y ADMIN. */

async function editor(formData: FormData) {
  const s = await verificarCsrf(formData);
  exigir(s.usuario.rol, "portada.administrar");
  return s;
}

function listo() {
  invalidarPortal();
  revalidatePath("/admin/historias");
}

export async function moverHistoria(formData: FormData) {
  await editor(formData);
  const id = z.uuid().parse(formData.get("id"));
  const dir = z.enum(["-1", "1"]).parse(formData.get("dir"));
  await moverTarjeta(prisma, id, dir === "1" ? 1 : -1);
  listo();
}

export async function quitarHistoria(formData: FormData) {
  await editor(formData);
  await quitarTarjeta(prisma, z.uuid().parse(formData.get("id")));
  listo();
}

export async function fijarLoEsencial(formData: FormData) {
  await editor(formData);
  await fijarEsencial(prisma, formData.get("fijar") === "1");
  listo();
}
