import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, isManagerLevel, resolveTenantForRequest } from "@/lib/supabase/server";
import { todayInChile, dateStrOffset } from "@/lib/utils";
import { CANALES, canalDe, lunesDe } from "@/lib/origen-nuevos";

// Clientes REALMENTE nuevos por semana y por origen (regla de la migración 221): personas sin ninguna ficha ni cita anterior
// en el negocio, identificadas por teléfono normalizado (o correo). Las fichas repetidas y los familiares con el mismo celular
// cuentan como «ya conocidos». Es la cifra para medir cuántos clientes nuevos trae la publicidad.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { ok } = await isManagerLevel();
  if (!ok) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const { tenantId, denied } = await resolveTenantForRequest(req.nextUrl.searchParams.get("tenantId"));
  if (denied) return NextResponse.json({ error: "No autorizado para ese negocio" }, { status: 403 });
  if (!tenantId || tenantId === "ALL") return NextResponse.json({ semanas: [], canales: CANALES, total: 0 });

  const semanasPedidas = Math.min(26, Math.max(4, Number(req.nextUrl.searchParams.get("semanas")) || 12));
  const hoy = todayInChile();
  const desde = lunesDe(dateStrOffset(hoy, -7 * (semanasPedidas - 1)));
  const { data, error } = await createAdminSupabase().rpc("clientes_realmente_nuevos", { p_tenant: tenantId, p_desde: desde });
  if (error) return NextResponse.json({ error: /does not exist|function/i.test(error.message) ? "Falta aplicar la migración 221" : "No se pudo calcular" }, { status: 500 });

  const semanas = new Map<string, Record<string, number>>();
  for (let i = 0; i < semanasPedidas; i++) semanas.set(lunesDe(dateStrOffset(hoy, -7 * (semanasPedidas - 1 - i))), Object.fromEntries(CANALES.map((c) => [c, 0])));
  const total: Record<string, number> = Object.fromEntries(CANALES.map((c) => [c, 0]));
  for (const f of (data || []) as any[]) {
    const lunes = lunesDe(String(f.primera_cita));
    const fila = semanas.get(lunes);
    if (!fila) continue;
    const c = canalDe(f);
    fila[c]++; total[c]++;
  }
  return NextResponse.json({
    desde, canales: CANALES, total,
    totalClientes: Object.values(total).reduce((a, b) => a + b, 0),
    semanas: Array.from(semanas.entries()).map(([lunes, v]) => ({ lunes, ...v, total: Object.values(v).reduce((a, b) => a + b, 0) })),
  });
}
