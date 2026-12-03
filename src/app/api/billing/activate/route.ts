import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant, resolveTenantForRequest } from "@/lib/supabase/server";
import { calculateSubscriptionAmount, validateProfessionals } from "@/lib/subscription-pricing";
import { MP_API, createCheckoutPreference, getMpPublicUrl } from "@/lib/mercadopago";
import { puedeActivar, refActivacion, type Periodo } from "@/lib/plan-activation";
import { contarAsientos } from "@/lib/seats";
import { montoAsistenteDeNegocio } from "@/lib/asistente-whatsapp";
import { montoPrepago } from "@/lib/promo-codigos";

// POST { plan, professionals, billing_period }: un negocio en prueba, en Lite o que canceló paga y activa su plan.
// Devuelve el link de Mercado Pago; el cambio se aplica solo cuando Mercado Pago confirma (webhook o /api/billing/sync).
export async function POST(req: NextRequest) {
  const { role } = await getCurrentUserRoleAndTenant();
  if (role !== "admin" && role !== "super_admin") return NextResponse.json({ error: "Solo un administrador puede activar un plan" }, { status: 403 });

  const body = await req.json().catch(() => ({} as any));
  const { tenantId } = await resolveTenantForRequest(body.tenantId);
  if (!tenantId || tenantId === "ALL") return NextResponse.json({ error: "No se pudo determinar el negocio" }, { status: 400 });
  const accessToken = process.env.MP_PLATFORM_ACCESS_TOKEN;
  if (!accessToken) return NextResponse.json({ error: "Mercado Pago no configurado" }, { status: 500 });

  const supabase = createAdminSupabase();
  const { data: tenant } = await supabase.from("tenants").select("plan, admin_email").eq("id", tenantId).single();
  const { data: sub } = await supabase.from("subscriptions").select("id, plan, status")
    .eq("tenant_id", tenantId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!tenant || !puedeActivar(sub, tenant.plan)) return NextResponse.json({ error: "Tu negocio ya tiene un plan pagado: usa «Mejorar tu plan»." }, { status: 400 });

  const plan = String(body.plan || "");
  if (plan === "lite" || plan === "enterprise") return NextResponse.json({ error: "Ese plan no se puede activar desde aquí" }, { status: 400 });
  const { data: planConfig } = await supabase.from("plan_limits").select("*").eq("plan", plan).maybeSingle();
  if (!planConfig || !(planConfig.price_clp > 0)) return NextResponse.json({ error: "Plan inválido" }, { status: 400 });

  const profesionales = Math.round(Number(body.professionals));
  const problema = validateProfessionals(planConfig, profesionales);
  if (problema) return NextResponse.json({ error: problema }, { status: 400 });
  const usados = await contarAsientos(supabase, tenantId);
  if (profesionales < usados) return NextResponse.json({ error: `Tienes ${usados} profesionales activos (los administradores que atienden también cuentan). Elige al menos ${usados} o desactiva a quienes sobren.` }, { status: 400 });

  // Promoción por haber probado: solo negocios EN PRUEBA pueden pagar 2 meses con 40 % menos y recibir el 3.º gratis.
  const periodo: Periodo = body.billing_period === "annual" ? "annual" : body.billing_period === "prepaid" && sub!.status === "trial" ? "prepaid" : "monthly";
  const monto = periodo === "prepaid"
    ? montoPrepago(calculateSubscriptionAmount(planConfig, profesionales, "monthly").monto) + (await montoAsistenteDeNegocio(supabase, tenantId, "monthly")) * 3
    : calculateSubscriptionAmount(planConfig, profesionales, periodo).monto + await montoAsistenteDeNegocio(supabase, tenantId, periodo);
  const referencia = refActivacion({ periodo, subscriptionId: sub!.id, plan, profesionales });
  const appUrl = getMpPublicUrl();
  const volver = `${appUrl}/dashboard/configuracion/facturacion`;

  if (periodo === "annual" || periodo === "prepaid") {
    const pref = await createCheckoutPreference({ accessToken, title: periodo === "prepaid" ? `re-booking — Plan ${planConfig.name} (3 meses: 2 con 40% menos + 1 gratis)` : `re-booking — Plan ${planConfig.name} (anual)`, amount: monto, payerEmail: tenant.admin_email, externalReference: referencia, backUrl: volver });
    if (!pref.ok) return NextResponse.json({ error: "No se pudo crear el link de pago" }, { status: 500 });
    return NextResponse.json({ checkoutUrl: pref.initPoint });
  }

  const res = await fetch(`${MP_API}/preapproval`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({
      reason: `re-booking — Plan ${planConfig.name} (mensual)`,
      external_reference: referencia,
      payer_email: tenant.admin_email,
      back_url: volver,
      notification_url: `${appUrl}/api/checkout/subscribe/webhook`,
      status: "pending",
      auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: monto, currency_id: "CLP" },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.init_point) {
    console.error("MercadoPago error (billing/activate):", data);
    return NextResponse.json({ error: "No se pudo iniciar el pago en Mercado Pago" }, { status: 500 });
  }
  return NextResponse.json({ checkoutUrl: data.init_point });
}
