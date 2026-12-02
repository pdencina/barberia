import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, requireRole, resolveTenantForRequest } from "@/lib/supabase/server";
import { cargarCredencialAbono } from "@/lib/deposit";
import { cancelarEnMp, sincronizarSocio } from "@/lib/membresias-mp";

// Socios de las membresías (solo administrador): lista con contadores, revisar pago y cancelar.
async function negocio(pedido: string | null) {
  const guard = await requireRole(["admin", "super_admin"]);
  if (!guard.ok) return { error: guard.response };
  const { tenantId } = await resolveTenantForRequest(pedido);
  if (!tenantId || tenantId === "ALL") return { error: NextResponse.json({ error: "Elige un negocio" }, { status: 400 }) };
  return { tenantId };
}

export async function GET(req: NextRequest) {
  const n = await negocio(new URL(req.url).searchParams.get("tenantId"));
  if ("error" in n) return n.error;
  const sb = createAdminSupabase();
  const { data, error } = await sb.from("membership_members")
    .select("id, plan_id, client_name, client_email, client_phone, member_code, price_kind, months, price, status, started_at, period_end, min_until, created_at, plan_snapshot")
    .eq("tenant_id", n.tenantId).neq("status", "pending").order("created_at", { ascending: false }).limit(1000);
  if (error) return NextResponse.json({ socios: [], contadores: null, aviso: /does not exist|schema cache/i.test(error.message) ? "Falta aplicar la migración 200 (socios)." : error.message });
  const inicioMes = new Date(); inicioMes.setDate(1); inicioMes.setHours(0, 0, 0, 0);
  const { data: pagos } = await sb.from("membership_payments").select("amount, paid_at").eq("tenant_id", n.tenantId).eq("status", "approved").gte("paid_at", inicioMes.toISOString());
  const socios = (data || []).map(({ plan_snapshot, ...s }: any) => ({ ...s, plan: plan_snapshot?.name || "Plan" }));
  const activos = socios.filter((s) => s.status === "active");
  return NextResponse.json({
    socios,
    contadores: {
      activos: activos.length,
      atrasados: socios.filter((s) => s.status === "past_due").length,
      mensualRecurrente: activos.filter((s) => s.price_kind === "mensual").reduce((t, s) => t + Number(s.price), 0),
      cobradoMes: (pagos || []).reduce((t: number, p: any) => t + Number(p.amount), 0),
    },
  });
}

// { id, accion: "revisar" | "cancelar" }
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const n = await negocio(b.tenantId);
  if ("error" in n) return n.error;
  const sb = createAdminSupabase();
  const { data: s } = await sb.from("membership_members").select("*").eq("id", b.id).eq("tenant_id", n.tenantId).maybeSingle();
  if (!s) return NextResponse.json({ error: "Socio no encontrado" }, { status: 404 });
  const cred = await cargarCredencialAbono(sb, n.tenantId);
  if (!cred.token) return NextResponse.json({ error: "El negocio no tiene Mercado Pago conectado" }, { status: 400 });
  if (b.accion === "cancelar") {
    if (s.price_kind === "mensual" && s.mp_preapproval_id) {
      const err = await cancelarEnMp(cred.token, s.mp_preapproval_id);
      if (err) return NextResponse.json({ error: err }, { status: 502 });
    }
    await sb.from("membership_members").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", s.id);
    return NextResponse.json({ ok: true, estado: "cancelled" });
  }
  const estado = await sincronizarSocio(sb, cred.token, s);
  return NextResponse.json({ ok: true, estado });
}
