import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, requireRole, resolveTenantForRequest } from "@/lib/supabase/server";
import { limpiarPlan, type PlanMembresia } from "@/lib/membresias";

// Membresías (etapa 1): el administrador arma sus planes y elige qué servicios entran.
// Todo exige administrador y el negocio sale de la sesión, nunca del navegador.
const FALTA = "Falta aplicar la migración 198 (membresías).";
const faltaTabla = (e: any) => !!e && (e.code === "42P01" || e.code === "42703" || /does not exist|schema cache/i.test(e.message || ""));

async function negocio(req: NextRequest, pedido?: string | null) {
  const guard = await requireRole(["admin", "super_admin"]);
  if (!guard.ok) return { error: guard.response };
  const { tenantId } = await resolveTenantForRequest(pedido ?? new URL(req.url).searchParams.get("tenantId"));
  if (!tenantId || tenantId === "ALL") return { error: NextResponse.json({ error: "Elige un negocio" }, { status: 400 }) };
  return { tenantId };
}

export async function GET(req: NextRequest) {
  const n = await negocio(req);
  if ("error" in n) return n.error;
  const sb = createAdminSupabase();
  const { data: t, error: te } = await sb.from("tenants").select("memberships_enabled").eq("id", n.tenantId).single();
  if (faltaTabla(te)) return NextResponse.json({ enabled: false, planes: [], aviso: FALTA });
  const { data, error } = await sb
    .from("membership_plans")
    .select("*, servicios:membership_plan_services(service_id, role, quantity, rule, choice_group, applies_to), precios:membership_plan_prices(kind, months, price, active)")
    .eq("tenant_id", n.tenantId)
    .order("sort_order")
    .order("created_at");
  if (faltaTabla(error)) return NextResponse.json({ enabled: false, planes: [], aviso: FALTA });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ enabled: !!t?.memberships_enabled, planes: data || [] });
}

// Crea o reemplaza un plan completo (datos, servicios y modalidades).
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const n = await negocio(req, body.tenantId);
  if ("error" in n) return n.error;
  const r = limpiarPlan(body.plan as PlanMembresia);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  const p = r.plan;
  const sb = createAdminSupabase();

  // Los servicios deben ser de este negocio.
  const ids = Array.from(new Set(p.servicios.map((s) => s.service_id)));
  const { data: propios } = await sb.from("services").select("id").eq("tenant_id", n.tenantId).in("id", ids);
  if ((propios || []).length !== ids.length) return NextResponse.json({ error: "Hay servicios que no son de este negocio" }, { status: 400 });

  const prods = p.settings.consumibles.map((c) => c.product_id);
  if (prods.length) {
    const { data: misProds } = await sb.from("products").select("id").eq("tenant_id", n.tenantId).in("id", prods);
    if ((misProds || []).length !== prods.length) return NextResponse.json({ error: "Hay consumibles que no son de este negocio" }, { status: 400 });
  }
  const fila = { tenant_id: n.tenantId, name: p.name, description: p.description || null, credits_per_month: p.credits_per_month, max_members: p.max_members || null, active: p.active, settings: p.settings, updated_at: new Date().toISOString() };
  let planId = p.id;
  if (planId) {
    const { data, error } = await sb.from("membership_plans").update(fila).eq("id", planId).eq("tenant_id", n.tenantId).select("id").maybeSingle();
    if (faltaTabla(error)) return NextResponse.json({ error: FALTA }, { status: 400 });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: "Plan no encontrado" }, { status: 404 });
  } else {
    const { data, error } = await sb.from("membership_plans").insert(fila).select("id").single();
    if (faltaTabla(error)) return NextResponse.json({ error: FALTA }, { status: 400 });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    planId = data.id;
  }

  // Reemplazo simple: aún no hay socios ligados a estas filas.
  await sb.from("membership_plan_services").delete().eq("plan_id", planId);
  await sb.from("membership_plan_prices").delete().eq("plan_id", planId);
  const e1 = (await sb.from("membership_plan_services").insert(p.servicios.map((s) => ({ ...s, plan_id: planId })))).error;
  const e2 = (await sb.from("membership_plan_prices").insert(p.precios.map((x) => ({ ...x, plan_id: planId })))).error;
  if (e1 || e2) return NextResponse.json({ error: (e1 || e2)!.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: planId });
}

// Interruptor del negocio: { enabled: boolean }.
export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const n = await negocio(req, body.tenantId);
  if ("error" in n) return n.error;
  const { error } = await createAdminSupabase().from("tenants").update({ memberships_enabled: !!body.enabled }).eq("id", n.tenantId);
  if (faltaTabla(error)) return NextResponse.json({ error: FALTA }, { status: 400 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const n = await negocio(req);
  if ("error" in n) return n.error;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Falta el plan" }, { status: 400 });
  const { error } = await createAdminSupabase().from("membership_plans").delete().eq("id", id).eq("tenant_id", n.tenantId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
