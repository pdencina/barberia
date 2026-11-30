import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, isManagerLevel, resolveTenantForRequest, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { leerConfigImpuesto, normalizarConfig, nombreImpuesto, resumenImpuestoMes } from "@/lib/impuesto-auto";
import { todayInChile } from "@/lib/utils";

export const dynamic = "force-dynamic";

// GET ?tenantId&mes → configuración y el ítem «Impuestos» del mes. Solo administración y recepción de ese negocio.
export async function GET(req: NextRequest) {
  const manager = await isManagerLevel();
  if (!manager.userId || !manager.ok) return NextResponse.json({ error: "No autorizado" }, { status: manager.userId ? 403 : 401 });
  const sp = new URL(req.url).searchParams;
  const { tenantId } = await resolveTenantForRequest(sp.get("tenantId"));
  if (!tenantId || tenantId === "ALL") return NextResponse.json({ error: "Elige un negocio" }, { status: 400 });
  const mes = /^\d{4}-\d{2}$/.test(sp.get("mes") || "") ? sp.get("mes")! : todayInChile().slice(0, 7);
  const sb = createAdminSupabase();
  try {
    const config = await leerConfigImpuesto(sb, tenantId);
    const resumen = config.enabled ? await resumenImpuestoMes(sb, config, tenantId, mes) : null;
    return NextResponse.json({ config, mes, nombre: nombreImpuesto(config, mes), resumen });
  } catch (e) {
    console.error("[finanzas/impuesto]", e);
    return NextResponse.json({ error: "No pude calcular el impuesto" }, { status: 500 });
  }
}

// PUT { tenantId, config } — solo el administrador.
export async function PUT(req: NextRequest) {
  const { userId, role } = await getCurrentUserRoleAndTenant();
  if (!userId || (role !== "admin" && role !== "super_admin")) return NextResponse.json({ error: "Solo el administrador puede cambiar esto" }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const { tenantId, denied } = await resolveTenantForRequest(b?.tenantId);
  if (denied || !tenantId || tenantId === "ALL") return NextResponse.json({ error: "Elige un negocio" }, { status: 400 });
  const config = normalizarConfig(b?.config);
  if (config.enabled && Object.keys(config.rates).length === 0) return NextResponse.json({ error: "Escribe el porcentaje de al menos un año (entre 0 y 50)" }, { status: 400 });
  const sb = createAdminSupabase();
  const { data, error } = await sb.from("tenant_settings").update({ tax_config: config }).eq("tenant_id", tenantId).select("tenant_id");
  let fallo = error;
  if (!fallo && !data?.length) fallo = (await sb.from("tenant_settings").insert({ tenant_id: tenantId, tax_config: config })).error;
  if (fallo) return NextResponse.json({ error: /tax_config|schema cache/i.test(fallo.message) ? "Falta aplicar la migración 191" : "No pude guardar" }, { status: 500 });
  return NextResponse.json({ success: true, config });
}
