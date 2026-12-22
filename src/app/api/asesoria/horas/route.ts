import { NextResponse } from "next/server";
import { errorBase, exigirNegocio, horasPorAsesor } from "@/lib/asesoria/servidor";

export const dynamic = "force-dynamic";

// Horas en que hay al menos un consultor libre (no se dice cuál).
export async function GET() {
  const g = await exigirNegocio();
  if (!g.ok) return g.response;
  try {
    const todas = new Set<string>();
    (await horasPorAsesor(g.db)).forEach((h) => h.forEach((x) => todas.add(x)));
    return NextResponse.json({ horas: Array.from(todas).sort() });
  } catch (e) { return errorBase(e, "horas"); }
}
