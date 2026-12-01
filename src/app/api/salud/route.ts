import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { redis } from "@/server/redis";
import { revisarSalud } from "@/server/salud";

/** /api/salud (13.2): 200 si la base de datos y Redis responden; 503 si no. Sin detalles técnicos. */
export async function GET() {
  const s = await revisarSalud(prisma, redis).catch(() => null);
  const ok = Boolean(s?.ok);
  return NextResponse.json(
    { estado: ok ? "ok" : "falla", baseDeDatos: s?.baseDeDatos.ok ?? false, redis: s?.redis.ok ?? false },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
