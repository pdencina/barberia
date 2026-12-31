import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant, resolveTenantForRequest } from "@/lib/supabase/server";
import { inicioDeHoy } from "@/lib/inasistencias";

export const dynamic = "force-dynamic";

async function acceso(req: NextRequest) {
  const s = await getCurrentUserRoleAndTenant();
  if (!s.userId || (s.role !== "admin" && s.role !== "super_admin")) return { error: NextResponse.json({ error: "Solo administración" }, { status: 403 }) };
  const { tenantId, denied } = await resolveTenantForRequest(req.nextUrl.searchParams.get("tenantId") ?? s.tenantId);
  if (denied || !tenantId || tenantId === "ALL") return { error: NextResponse.json({ error: "Negocio no válido" }, { status: 400 }) };
  return { tenantId, db: createAdminSupabase() };
}

export async function GET(req: NextRequest) {
  const a = await acceso(req); if ("error" in a) return a.error;
  const r = await a.db.from("tenants").select("no_show_policy_since").eq("id", a.tenantId).maybeSingle();
  if (r.error) return NextResponse.json({ activa: false, falta: "Falta aplicar la migración 231." });
  const desde = r.data?.no_show_policy_since ?? null;
  let avisos = 0;
  if (desde) avisos = (await a.db.from("appointments").select("id", { count: "exact", head: true }).eq("tenant_id", a.tenantId).not("no_show_notice_at", "is", null)).count ?? 0;
  return NextResponse.json({ activa: !!desde, avisos });
}

export async function PUT(req: NextRequest) {
  const a = await acceso(req); if ("error" in a) return a.error;
  const activa = (await req.json().catch(() => null))?.activa === true;
  const r = await a.db.from("tenants").update({ no_show_policy_since: activa ? inicioDeHoy() : null }).eq("id", a.tenantId);
  if (r.error) return NextResponse.json({ error: "Falta aplicar la migración 231." }, { status: 500 });
  return NextResponse.json({ activa });
}
