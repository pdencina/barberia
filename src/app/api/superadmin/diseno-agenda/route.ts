import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { claveDe, CLAVE_GENERAL, esUuid, normalizarDiseno, TEMAS } from "@/lib/diseno-agenda";

export const dynamic = "force-dynamic";

const errorDe = (message: string) => {
  const falta = /platform_settings/.test(message) && /does not exist|schema cache/i.test(message);
  return NextResponse.json({ error: falta ? "Falta aplicar la migración 192" : message }, { status: falta ? 503 : 500 });
};

// El diseño general y la lista de negocios que tienen uno propio. Solo super_admin.
export async function GET() {
  const { role } = await getCurrentUserRoleAndTenant();
  if (role !== "super_admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const sb = createAdminSupabase();
  const [{ data, error }, { data: tenants }] = await Promise.all([
    sb.from("platform_settings").select("key, value").like("key", `${CLAVE_GENERAL}%`),
    sb.from("tenants").select("id, name, slug").eq("active", true).order("name"),
  ]);
  if (error) return errorDe(error.message);
  const propios: Record<string, unknown> = {};
  let general: unknown = null;
  for (const f of (data as any[]) || []) {
    if (f.key === CLAVE_GENERAL) general = f.value;
    else if (f.key.startsWith(`${CLAVE_GENERAL}:`) && !f.value?.usarGeneral) propios[f.key.slice(CLAVE_GENERAL.length + 1)] = normalizarDiseno(f.value);
  }
  return NextResponse.json({ general: normalizarDiseno(general), propios, negocios: tenants || [] });
}

// Publica el diseño general, o el propio de un negocio ({tenantId}); con {usarGeneral:true} el negocio vuelve al general. Solo super_admin.
export async function PUT(req: NextRequest) {
  const { role } = await getCurrentUserRoleAndTenant();
  if (role !== "super_admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const tenantId = body?.tenantId;
  if (tenantId !== undefined && tenantId !== null && !esUuid(tenantId)) return NextResponse.json({ error: "Negocio no válido" }, { status: 400 });
  const volver = !!tenantId && body?.usarGeneral === true;
  if (!volver && !TEMAS.some((t) => t.id === body?.diseno?.tema)) return NextResponse.json({ error: "Elige un diseño" }, { status: 400 });

  const value = volver ? { usarGeneral: true } : normalizarDiseno(body.diseno);
  const { error } = await createAdminSupabase().from("platform_settings")
    .upsert({ key: tenantId ? claveDe(tenantId) : CLAVE_GENERAL, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) return errorDe(error.message);
  return NextResponse.json({ ok: true });
}
