// Logica compartida de los pagos de suscripcion (webhook de Mercado Pago y respaldo al volver el cliente).
import { provisionTenant } from "@/lib/tenant-provisioning";
import { calculateSubscriptionAmount, type BillingPeriod } from "@/lib/subscription-pricing";
import { mpGet, MP_API } from "@/lib/mercadopago";
import { LITE_PERIODO_DIAS, esLite } from "@/lib/plan-lite";
import { PREPAGO, PERIODO_PREPAGO, montoPrepago } from "@/lib/promo-codigos";
import { sendCapiEvent, sanitizeMarketing } from "@/lib/meta-capi";
import { aplicarBeneficiosReferidos, repoSupabase, mpReal } from "@/lib/referidos-beneficios";
import { ASISTENTES, esAsistente, montoAsistenteDeNegocio } from "@/lib/asistente-whatsapp";
import { revisarPromoDeSuscripcion } from "@/lib/promo-codigos-servidor";
import { aplicarActivacion, leerRefActivacion, PREFIJO_ACTIVAR, type RefActivacion } from "@/lib/plan-activation";

// Un pago confirmado que no se pudo aplicar nunca queda en silencio: aviso a los super admin.
async function avisarPagoSinAplicar(titulo: string, detalle: string) {
  try {
    const { notifyPlatform } = await import("@/lib/platform-alerts");
    await notifyPlatform({ kind: "payment_failed", title: titulo, body: detalle, url: "/dashboard/superadmin/tenants" });
  } catch {}
}

// ---------------------------------------------------------------------------
// Alta de negocio (compartida por el primer pago mensual y el pago anual)
// ---------------------------------------------------------------------------
export async function provisionFromSignup(signupRequest: any, supabase: any, mpPreapprovalId: string | null) {
  const { data: planConfig } = await supabase
    .from("plan_limits")
    .select("max_professionals, max_branches, price_clp")
    .eq("plan", signupRequest.plan)
    .single();

  const billingPeriod: BillingPeriod = signupRequest.billing_period === "annual" ? "annual" : "monthly";

  // Se «toma» el registro antes de crear: si el aviso de Mercado Pago y el regreso del cliente llegan juntos, solo uno crea el negocio.
  const { data: tomado, error: errorToma } = await supabase.from("signup_requests").update({ status: "creating" })
    .eq("id", signupRequest.id).eq("status", "pending").select("id").maybeSingle();
  if (errorToma) throw new Error(errorToma.message);
  if (!tomado) return null;

  try {
    const { tenant } = await provisionTenant({
      name: signupRequest.name,
      slug: signupRequest.slug,
      rutEmpresa: signupRequest.rut_empresa,
      adminEmail: String(signupRequest.admin_email).trim().toLowerCase(),
      adminName: signupRequest.admin_name,
      phone: signupRequest.phone,
      plan: signupRequest.plan,
      maxProfessionals: signupRequest.professionals || planConfig?.max_professionals || 1,
      maxBranches: planConfig?.max_branches || 1,
      status: "active",
      periodDays: esLite(signupRequest.plan) ? LITE_PERIODO_DIAS : signupRequest.billing_period === PERIODO_PREPAGO ? PREPAGO.diasCubiertos : billingPeriod === "annual" ? 365 : 30,
      // Se guarda lo que realmente se cobra por ciclo (con profesionales extra, IVA y dcto.)
      // Prepago: lo pagado cubre 3 meses; se guarda el precio mensual normal (el que corre después).
      priceClp: signupRequest.billing_period === PERIODO_PREPAGO && planConfig ? calculateSubscriptionAmount(planConfig, signupRequest.professionals || 1, "monthly").monto : signupRequest.amount || planConfig?.price_clp || 0,
      billingPeriod,
      mpPreapprovalId,
    });

    await supabase.from("signup_requests").update({ status: "paid", tenant_id: tenant.id }).eq("id", signupRequest.id);
    if (esAsistente(signupRequest.whatsapp_addon)) {
      const a = ASISTENTES[signupRequest.whatsapp_addon as keyof typeof ASISTENTES];
      const { error: ea } = await supabase.from("tenants").update({ whatsapp_addon: signupRequest.whatsapp_addon }).eq("id", tenant.id);
      await avisarPagoSinAplicar("Activar asistente de WhatsApp", `${signupRequest.name} (${signupRequest.admin_email}${signupRequest.phone ? `, ${signupRequest.phone}` : ""}) compró ${a.nombre}: ${a.confirmaciones} confirmaciones al mes. Hay que conectar su número.${ea ? ` OJO: no quedó guardado (${ea.message}).` : ""}`);
    }
    // Venta medida en Meta desde el servidor (CAPI). Mismo event_id que el navegador => se cuenta una sola vez. Nunca afecta el alta.
    try {
      await sendCapiEvent({
        eventName: "Purchase", eventId: `purchase_${signupRequest.id}`,
        email: signupRequest.admin_email, phone: signupRequest.phone, firstName: String(signupRequest.admin_name || "").split(" ")[0],
        attribution: sanitizeMarketing(signupRequest.ad_attribution), value: Number(signupRequest.amount) || 0, contentName: signupRequest.plan,
      });
    } catch {}
    // Referido: queda "pagado" (el beneficio se aplica en una etapa posterior). Nunca afecta el alta.
    try {
      const { data: ref } = await supabase.from("referrals").update({ status: "pagado", referred_tenant_id: tenant.id, paid_at: new Date().toISOString() }).eq("referred_signup_id", signupRequest.id).eq("status", "pendiente").select("id, referrer_tenant_id").maybeSingle();
      // Mes gratis para quien invito (un credito por referido; el unique evita duplicados).
      if (ref) await supabase.from("referral_credits").insert({ tenant_id: ref.referrer_tenant_id, referral_id: ref.id });
    } catch {}
    return tenant;
  } catch (e: any) {
    // Pago/autorizacion confirmados pero fallo el alta (p. ej. slug tomado entretanto):
    // signup_request vuelve a "pending" (visible y reintentable: Mercado Pago repite el aviso) y se avisa al super admin.
    console.error("[subscribe/webhook] provisioning failed after confirmed payment:", e.message);
    await supabase.from("signup_requests").update({ status: "pending" }).eq("id", signupRequest.id).eq("status", "creating");
    await avisarPagoSinAplicar("Pagaron y NO se creó la cuenta", `${signupRequest.name} (${signupRequest.admin_email}), plan ${signupRequest.plan}, $${Number(signupRequest.amount || 0).toLocaleString("es-CL")}. Motivo: ${e.message}`);
    throw e;
  }
}

export async function reactivateTenant(supabase: any, tenantId: string) {
  await supabase.from("tenants").update({ status: "active" }).eq("id", tenantId).in("status", ["past_due", "suspended"]);
}

// ---------------------------------------------------------------------------
// MENSUAL — estado de la suscripcion
// ---------------------------------------------------------------------------
export async function handlePreapprovalUpdate(preapprovalId: string, accessToken: string, supabase: any) {
  const preapproval = await mpGet(`/preapproval/${preapprovalId}`, accessToken);
  if (!preapproval) return;

  const signupRequestId = preapproval.external_reference;
  if (!signupRequestId) return;

  // Reactivacion de un negocio con cobro fallido / suspendido (nueva suscripcion en MP).
  if (typeof signupRequestId === "string" && signupRequestId.startsWith("reactivate:")) {
    await handleReactivation(preapprovalId, preapproval, accessToken, supabase);
    return;
  }

  // Activación de un plan en un negocio que ya existe (prueba, Lite o cancelado).
  if (typeof signupRequestId === "string" && signupRequestId.startsWith(PREFIJO_ACTIVAR)) {
    const r = leerRefActivacion(signupRequestId);
    if (r && preapproval.status === "authorized") {
      await activar(supabase, r, { preapprovalId, monto: Number(preapproval.auto_recurring?.transaction_amount) || 0, accessToken });
      const found = await mpGet(`/authorized_payments/search?preapproval_id=${preapprovalId}`, accessToken);
      for (const p of found?.results || []) if (p?.id) await handleAuthorizedPayment(String(p.id), accessToken, supabase);
    } else if (preapproval.status === "cancelled") {
      await marcarCancelada(supabase, preapprovalId);
    }
    return;
  }

  const { data: signupRequest } = await supabase.from("signup_requests").select("*").eq("id", signupRequestId).single();
  if (!signupRequest) return;

  if (preapproval.status === "authorized" && signupRequest.status === "pending") {
    const tenant = await provisionFromSignup(signupRequest, supabase, preapprovalId);
    if (tenant) {
      // Registrar el primer cobro (el aviso de "authorized_payment" puede no haber llegado).
      try {
        const found = await mpGet(`/authorized_payments/search?preapproval_id=${preapprovalId}`, accessToken);
        for (const r of found?.results || []) {
          if (r?.id) await handleAuthorizedPayment(String(r.id), accessToken, supabase);
        }
      } catch (e: any) {
        console.error("[subscribe/webhook] no se pudo registrar el primer cobro:", e?.message || e);
      }
    }
    return;
  }

  if (preapproval.status === "cancelled" && signupRequest.tenant_id) {
    await marcarCancelada(supabase, preapprovalId);
  }
}

// Solo la primera vez (no se pisa la fecha de corte ya avisada). grace_until se limpia: pasa a significar «corte avisado».
async function marcarCancelada(supabase: any, preapprovalId: string) {
  await supabase.from("subscriptions")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString(), grace_until: null })
    .eq("mp_preapproval_id", preapprovalId).neq("status", "cancelled");
}

async function activar(supabase: any, r: RefActivacion, pago: { preapprovalId: string | null; monto: number; accessToken: string }) {
  try {
    return await aplicarActivacion(supabase, r, pago);
  } catch (e: any) {
    await avisarPagoSinAplicar("Pagaron y NO se activó el plan", `Suscripción ${r.subscriptionId}, plan ${r.plan}, $${pago.monto.toLocaleString("es-CL")}. Motivo: ${e.message}`);
    throw e;
  }
}

// ---------------------------------------------------------------------------
// MENSUAL — un cobro periodico
// ---------------------------------------------------------------------------
export async function handleAuthorizedPayment(authorizedPaymentId: string, accessToken: string, supabase: any) {
  const authorizedPayment = await mpGet(`/authorized_payments/${authorizedPaymentId}`, accessToken);
  if (!authorizedPayment) return;

  const preapprovalId = authorizedPayment.preapproval_id;
  if (!preapprovalId) return;

  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("id, tenant_id, plan, billing_period")
    .eq("mp_preapproval_id", preapprovalId)
    .single();
  if (!subscription) return;

  // status del authorized_payment: "processed" (cobrado) o "rejected"/"cancelled"; el
  // payment.status anidado (si viene) es el flag exacto de la transaccion con tarjeta.
  const approved = authorizedPayment.status === "processed" || authorizedPayment.payment?.status === "approved";
  const rejected = authorizedPayment.status === "rejected" || authorizedPayment.payment?.status === "rejected";

  const mpPaymentId = String(authorizedPaymentId);
  const { data: existing } = await supabase
    .from("subscription_payments")
    .select("status")
    .eq("mp_payment_id", mpPaymentId)
    .maybeSingle();
  if (existing?.status === "approved") return; // ya aplicado (notificacion repetida)

  await supabase.from("subscription_payments").upsert(
    {
      tenant_id: subscription.tenant_id,
      plan: subscription.plan,
      amount: authorizedPayment.transaction_amount || 0,
      mp_payment_id: mpPaymentId,
      status: approved ? "approved" : rejected ? "rejected" : "pending",
    },
    { onConflict: "mp_payment_id" }
  );

  if (approved) {
    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setDate(periodEnd.getDate() + (subscription.billing_period === "annual" ? 365 : 30));

    await supabase
      .from("subscriptions")
      .update({
        status: "active",
        grace_until: null,
        current_period_start: now.toISOString(),
        current_period_end: periodEnd.toISOString(),
      })
      .eq("id", subscription.id);
    await reactivateTenant(supabase, subscription.tenant_id);
    // Promoción con código: pausa para el mes gratis y, al terminar, vuelve al precio normal.
    await revisarPromoDeSuscripcion(supabase, accessToken, preapprovalId, true);
    // Referidos (etapas 2 y 3): vuelve al precio normal tras el descuento / reembolsa el cobro del mes gratis. Nunca rompe el registro del pago.
    try {
      const { data: sub } = await supabase.from("subscriptions").select("amount").eq("id", subscription.id).maybeSingle();
      const r = await aplicarBeneficiosReferidos({
        tenantId: subscription.tenant_id, preapprovalId, montoSuscripcion: Number(sub?.amount) || 0,
        pago: { authorizedPaymentId: mpPaymentId, paymentId: authorizedPayment.payment?.id ? String(authorizedPayment.payment.id) : null, monto: Number(authorizedPayment.transaction_amount) || 0 },
        activo: process.env.NEXT_PUBLIC_REFERIDOS === "1",
      }, repoSupabase(supabase), mpReal(accessToken));
      if (r.avisos.length) console.error("[referidos] avisos:", r.avisos.join(" | "));
    } catch (e: any) { console.error("[referidos] error ignorado:", e?.message || e); }
  } else if (rejected) {
    // Renovacion fallida: 2 dias de gracia antes de que el cron suspenda el negocio.
    const graceUntil = new Date();
    graceUntil.setDate(graceUntil.getDate() + 2);

    await supabase
      .from("subscriptions")
      .update({ status: "past_due", grace_until: graceUntil.toISOString() })
      .eq("id", subscription.id);
    await supabase.from("tenants").update({ status: "past_due" }).eq("id", subscription.tenant_id).eq("status", "active");
    try {
      const { notifyPlatform, tenantLabel } = await import("@/lib/platform-alerts");
      await notifyPlatform({
        kind: "payment_failed",
        title: "Falló el cobro de un negocio",
        body: `${await tenantLabel(supabase, subscription.tenant_id)}: la renovación fue rechazada. Tiene 2 días de gracia antes de suspenderse.`,
        url: "/dashboard/superadmin/tenants",
      });
    } catch {}
  }
}

// ---------------------------------------------------------------------------
// ANUAL — pago unico (primer pago, renovacion o mejora de plan)
// ---------------------------------------------------------------------------
export async function handleOneTimePayment(paymentId: string, accessToken: string, supabase: any) {
  const payment = await mpGet(`/v1/payments/${paymentId}`, accessToken);
  if (!payment || payment.status !== "approved") return; // pending/rejected: no se hace nada

  const ref: string = payment.external_reference || "";
  if (!ref) return;

  const mpPaymentId = String(paymentId);
  const { data: existing } = await supabase
    .from("subscription_payments")
    .select("status")
    .eq("mp_payment_id", mpPaymentId)
    .maybeSingle();
  if (existing?.status === "approved") return; // ya aplicado

  const paidAmount = Number(payment.transaction_amount || 0);

  // --- Activación anual (prueba, Lite o cancelado) ----------------------
  if (ref.startsWith(PREFIJO_ACTIVAR)) {
    const r = leerRefActivacion(ref);
    if (!r || r.periodo === "monthly") return; // los cobros mensuales llegan como authorized_payment
    const { data: planConfig } = await supabase.from("plan_limits").select("*").eq("plan", r.plan).single();
    if (!planConfig) throw new Error(`activación con plan desconocido ${r.plan}`);
    const { data: dueno } = await supabase.from("subscriptions").select("tenant_id").eq("id", r.subscriptionId).maybeSingle();
    const prep = r.periodo === "prepaid";
    const extraAsistente = dueno ? (prep ? 3 * await montoAsistenteDeNegocio(supabase, dueno.tenant_id, "monthly") : await montoAsistenteDeNegocio(supabase, dueno.tenant_id, "annual")) : 0;
    const esperado = prep ? montoPrepago(calculateSubscriptionAmount(planConfig, r.profesionales, "monthly").monto) : calculateSubscriptionAmount(planConfig, r.profesionales, "annual").monto;
    if (paidAmount + 1 < esperado + extraAsistente) {
      await avisarPagoSinAplicar("Pago de activación por menos de lo debido", `Suscripción ${r.subscriptionId}: pagaron $${paidAmount.toLocaleString("es-CL")} por el plan ${r.plan}. No se activó.`);
      return;
    }
    const hecho = await activar(supabase, r, { preapprovalId: null, monto: paidAmount, accessToken });
    if (hecho) await supabase.from("subscription_payments").upsert(
      { tenant_id: hecho.tenantId, plan: r.plan, amount: paidAmount, mp_payment_id: mpPaymentId, status: "approved" },
      { onConflict: "mp_payment_id" }
    );
    return;
  }

  // --- Renovacion anual --------------------------------------------------
  if (ref.startsWith("renew:")) {
    const subscriptionId = ref.slice("renew:".length);
    const { data: sub } = await supabase
      .from("subscriptions")
      .select("id, tenant_id, plan, current_period_end")
      .eq("id", subscriptionId)
      .single();
    if (!sub) return;

    // Se renueva desde el vencimiento actual (no se pierden dias si paga antes).
    const base = sub.current_period_end && new Date(sub.current_period_end) > new Date() ? new Date(sub.current_period_end) : new Date();
    const periodEnd = new Date(base);
    periodEnd.setDate(periodEnd.getDate() + 365);

    await supabase.from("subscription_payments").upsert(
      { tenant_id: sub.tenant_id, plan: sub.plan, amount: paidAmount, mp_payment_id: mpPaymentId, status: "approved" },
      { onConflict: "mp_payment_id" }
    );
    await supabase
      .from("subscriptions")
      .update({
        status: "active",
        grace_until: null,
        amount: paidAmount,
        current_period_start: base.toISOString(),
        current_period_end: periodEnd.toISOString(),
        renewal_reminder_stage: 0,
        cancelled_at: null,
      })
      .eq("id", sub.id);
    await reactivateTenant(supabase, sub.tenant_id);
    return;
  }

  // --- Mejora de plan (diferencia prorrateada) --------------------------
  if (ref.startsWith("upgrade:")) {
    const [, subscriptionId, targetPlan, profRaw] = ref.split(":");
    const professionals = parseInt(profRaw, 10);
    const { data: sub } = await supabase
      .from("subscriptions")
      .select("id, tenant_id, plan, amount, current_period_end")
      .eq("id", subscriptionId)
      .single();
    const { data: planConfig } = await supabase
      .from("plan_limits")
      .select("*") // incluye seat_prices (migracion 109) si existe
      .eq("plan", targetPlan)
      .single();
    if (!sub || !planConfig || !professionals) return;

    const newAnnual = calculateSubscriptionAmount(planConfig, professionals, "annual").monto + await montoAsistenteDeNegocio(supabase, sub.tenant_id, "annual");

    await supabase.from("subscription_payments").upsert(
      { tenant_id: sub.tenant_id, plan: targetPlan, amount: paidAmount, mp_payment_id: mpPaymentId, status: "approved" },
      { onConflict: "mp_payment_id" }
    );
    await supabase.from("subscriptions").update({ plan: targetPlan, amount: newAnnual }).eq("id", sub.id);
    await supabase
      .from("tenants")
      .update({ plan: targetPlan, max_professionals: professionals, max_branches: planConfig.max_branches })
      .eq("id", sub.tenant_id);
    return;
  }

  // --- Primer pago anual: se crea el negocio ----------------------------
  const { data: signupRequest } = await supabase.from("signup_requests").select("*").eq("id", ref).single();
  if (!signupRequest || signupRequest.status !== "pending") return;
  // En el plan mensual el negocio lo crea la autorización de la suscripción (así queda enlazada a sus cobros), no este aviso de pago.
  if (signupRequest.billing_period !== "annual" && signupRequest.billing_period !== PERIODO_PREPAGO) return;

  // Defensa extra: lo pagado debe cubrir lo que calculamos al iniciar el registro.
  if (signupRequest.amount && paidAmount + 1 < Number(signupRequest.amount)) {
    console.error("[subscribe/webhook] monto pagado menor al esperado", { paidAmount, expected: signupRequest.amount });
    await avisarPagoSinAplicar("Pago por menos de lo debido", `${signupRequest.name} (${signupRequest.admin_email}) pagó $${paidAmount.toLocaleString("es-CL")} y eran $${Number(signupRequest.amount).toLocaleString("es-CL")}. No se creó la cuenta.`);
    return;
  }

  const tenant = await provisionFromSignup(signupRequest, supabase, null);
  if (tenant) {
    await supabase.from("subscription_payments").upsert(
      { tenant_id: tenant.id, plan: signupRequest.plan, amount: paidAmount, mp_payment_id: mpPaymentId, status: "approved" },
      { onConflict: "mp_payment_id" }
    );
  }
}


// ---------------------------------------------------------------------------
// MENSUAL — reactivacion: la suscripcion nueva reemplaza a la que fallo
// ---------------------------------------------------------------------------
async function handleReactivation(preapprovalId: string, preapproval: any, accessToken: string, supabase: any) {
  if (preapproval.status !== "authorized") return;

  const subscriptionId = String(preapproval.external_reference).slice("reactivate:".length);
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("id, tenant_id, mp_preapproval_id")
    .eq("id", subscriptionId)
    .single();
  if (!sub) return;
  if (sub.mp_preapproval_id === preapprovalId) return; // ya aplicada (aviso repetido)

  const oldPreapprovalId: string | null = sub.mp_preapproval_id;
  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setDate(periodEnd.getDate() + 30);

  await supabase
    .from("subscriptions")
    .update({
      mp_preapproval_id: preapprovalId,
      status: "active",
      grace_until: null,
      cancelled_at: null,
      current_period_start: now.toISOString(),
      current_period_end: periodEnd.toISOString(),
    })
    .eq("id", sub.id);
  await reactivateTenant(supabase, sub.tenant_id);

  // La suscripcion anterior se cancela en MP para no cobrar dos veces.
  if (oldPreapprovalId) {
    try {
      await fetch(`${MP_API}/preapproval/${oldPreapprovalId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ status: "cancelled" }),
      });
    } catch (e: any) {
      console.error("[subscribe/webhook] no se pudo cancelar la suscripcion anterior:", e?.message || e);
    }
  }

  // Registrar el cobro de la reactivacion.
  try {
    const found = await mpGet(`/authorized_payments/search?preapproval_id=${preapprovalId}`, accessToken);
    for (const r of found?.results || []) {
      if (r?.id) await handleAuthorizedPayment(String(r.id), accessToken, supabase);
    }
  } catch (e: any) {
    console.error("[subscribe/webhook] no se pudo registrar el cobro de reactivacion:", e?.message || e);
  }
}
