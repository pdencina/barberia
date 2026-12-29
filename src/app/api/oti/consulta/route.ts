import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, requireRole, resolveTenantForRequest } from "@/lib/supabase/server";
import { calcularCifras } from "@/lib/oti/cifras";

export const dynamic = "force-dynamic";

// Cifras para Oti. SOLO administrador/super admin. El negocio sale de la sesion (nunca del navegador) y cada filtro lleva tenant_id.
export async function POST(req: NextRequest) {
  const guard = await requireRole(["admin", "super_admin"]);
  if (!guard.ok) return guard.response;
  const { tenantId } = await resolveTenantForRequest(null);
  if (!tenantId || tenantId === "ALL") return NextResponse.json({ error: "Elige un negocio para consultar sus cifras." }, { status: 400 });
  const { status, d } = await calcularCifras(createAdminSupabase(), tenantId, await req.json().catch(() => ({})));
  return NextResponse.json(d, { status });
}
