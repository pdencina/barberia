import { aplicarPromo, type MpPromo, type RepoPromo } from "@/lib/promo-codigos";

const repo = (db: any): RepoPromo => ({
  async marcarCobroGratis(id, paymentId) { await db.from("promo_redemptions").update({ free_payment_id: paymentId }).eq("id", id); },
  async marcarReembolsado(id) { await db.from("promo_redemptions").update({ free_refunded_at: new Date().toISOString() }).eq("id", id); },
  async cerrar(id) { await db.from("promo_redemptions").update({ ended_at: new Date().toISOString() }).eq("id", id); },
});

const mp = (token: string): MpPromo => {
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  return {
    async reembolsar(paymentId, monto, clave) {
      const r = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}/refunds`, { method: "POST", headers: { ...headers, "X-Idempotency-Key": clave }, body: JSON.stringify({ amount: monto }) });
      return r.ok;
    },
    async cambiarMonto(preapprovalId, monto) {
      const r = await fetch(`https://api.mercadopago.com/preapproval/${preapprovalId}`, { method: "PUT", headers, body: JSON.stringify({ auto_recurring: { transaction_amount: monto, currency_id: "CLP" } }) });
      return r.ok;
    },
  };
};

/** Revisa la promoción de una suscripción tras un cobro (o desde el cron). Nunca lanza: no debe frenar el registro de un pago. */
export async function revisarPromoDeSuscripcion(db: any, accessToken: string, preapprovalId: string, cobro: { paymentId: string | null; monto: number } | null) {
  try {
    const { data: c, error } = await db.from("promo_redemptions").select("*").eq("preapproval_id", preapprovalId).is("ended_at", null).maybeSingle();
    if (error || !c) return;
    const { data: sub } = await db.from("subscriptions").select("tenant_id, amount, status").eq("mp_preapproval_id", preapprovalId).maybeSingle();
    if (!sub || sub.status === "cancelled") return;
    const { count, error: ec } = await db.from("subscription_payments").select("id", { count: "exact", head: true })
      .eq("tenant_id", sub.tenant_id).eq("status", "approved").gte("created_at", c.created_at);
    if (ec) return;
    const r = await aplicarPromo({
      canje: { id: c.id, fullAmount: c.full_amount, discountAmount: c.discount_amount, freePaymentId: c.free_payment_id, refunded: !!c.free_refunded_at },
      cobros: count || 0, cobro, preapprovalId, precioNormal: Number(sub.amount) || 0,
    }, repo(db), mp(accessToken));
    if (r.avisos.length) {
      const { notifyPlatform, tenantLabel } = await import("@/lib/platform-alerts");
      await notifyPlatform({ kind: "payment_failed", title: "Promoción con código: revisar", body: `${await tenantLabel(db, sub.tenant_id)} (${c.code}): ${r.avisos.join(" · ")}. Se reintenta mañana.` });
    }
  } catch (e: any) {
    console.error("[promo-codigos]", e?.message || e);
  }
}
