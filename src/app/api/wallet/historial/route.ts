import { NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { ganadoPorMes } from "@/lib/ganado-mes";
import { todayInChile } from "@/lib/utils";

export const dynamic = "force-dynamic";

// Crecimiento de la propia persona (últimos 12 meses): lo que ganó, clientes atendidos y clientes nuevos (primera vez contigo).
// Solo muestra lo de quien tiene la sesión abierta; el profesional nunca llega por el navegador.
export async function GET() {
  const { userId, role } = await getCurrentUserRoleAndTenant();
  if (!userId || !role || role === "client") return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  try {
    const filas = await ganadoPorMes(createAdminSupabase(), userId, todayInChile().slice(0, 7));
    return NextResponse.json(filas ? { meses: filas, sinDatos: false } : { meses: [], sinDatos: true });
  } catch (e) {
    console.error("[wallet/historial]", e);
    return NextResponse.json({ error: "No pude calcular tu crecimiento" }, { status: 500 });
  }
}
