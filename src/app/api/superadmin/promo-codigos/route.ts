import { NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { PROMO, promoVigente } from "@/lib/promo-codigos";

export const dynamic = "force-dynamic";

// Contador de la promoción: por cada código, cuántos empezaron, cuántos pagaron, meses gratis entregados y lo cobrado. Solo super_admin.
export async function GET() {
  const { role } = await getCurrentUserRoleAndTenant();
  if (role !== "super_admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const sb = createAdminSupabase();
  const { data, error } = await sb.from("promo_redemptions")
    .select("code, plan, discount_amount, free_refunded_at, created_at, signup:signup_requests(name, status, tenant_id)")
    .order("created_at", { ascending: false }).limit(2000);
  if (error) return NextResponse.json({ error: "Falta aplicar la migración 193" }, { status: 503 });
  const filas = (data as any[]) || [];
  const tenants = filas.map((f) => f.signup?.tenant_id).filter(Boolean);
  const { data: pagos } = tenants.length
    ? await sb.from("subscription_payments").select("tenant_id, amount, created_at").eq("status", "approved").in("tenant_id", tenants)
    : { data: [] as any[] };
  const codigos = PROMO.codigos.map((codigo) => {
    const mias = filas.filter((f) => f.code === codigo);
    const pagadas = mias.filter((f) => f.signup?.status === "paid");
    const cobrado = pagadas.reduce((s, f) => s
      + ((pagos as any[]) || []).filter((p) => p.tenant_id === f.signup.tenant_id && p.created_at >= f.created_at).reduce((a, p) => a + (Number(p.amount) || 0), 0)
      - (f.free_refunded_at ? Number(f.discount_amount) || 0 : 0), 0);
    return {
      codigo, empezaron: mias.length, pagaron: pagadas.length, gratis: pagadas.filter((f) => f.free_refunded_at).length, cobrado,
      negocios: pagadas.map((f) => ({ nombre: f.signup.name, plan: f.plan, fecha: String(f.created_at).slice(0, 10) })),
    };
  });
  return NextResponse.json({ vigente: promoVigente(), hasta: PROMO.hasta, codigos });
}
