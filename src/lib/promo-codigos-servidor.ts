import { aplicarPromo, type MpPromo, type RepoPromo } from "@/lib/promo-codigos";

const repo = (db: any): RepoPromo => ({
  async marcarPausa(id, reanudar) { await db.from("promo_redemptions").update({ paused_at: new Date().toISOString(), resume_at: reanudar.toISOString() }).eq("id", id); },
  async marcarReanudada(id) { await db.from("promo_redemptions").update({ resumed_at: new Date().toISOString() }).eq("id", id); },
  async cerrar(id) { await db.from("promo_redemptions").update({ ended_at: new Date().toISOString() }).eq("id", id); },
});

const mp = (token: string): MpPromo => {
  const cambiar = async (preapprovalId: string, cuerpo: object) => (await fetch(`https://api.mercadopago.com/preapproval/${preapprovalId}`, {
    method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(cuerpo),
  })).ok;
  return {
    pausar: (id) => cambiar(id, { status: "paused" }),
    reanudar: (id) => cambiar(id, { status: "authorized" }),
    cambiarMonto: (id, monto) => cambiar(id, { auto_recurring: { transaction_amount: monto, currency_id: "CLP" } }),
  };
};

/** Revisa la promoción de una suscripción tras un cobro (o desde el cron). Nunca lanza: no debe frenar el registro de un pago. */
export async function revisarPromoDeSuscripcion(db: any, accessToken: string, preapprovalId: string, esCobroNuevo: boolean) {
  try {
    const { data: c, error } = await db.from("promo_redemptions").select("*").eq("preapproval_id", preapprovalId).is("ended_at", null).maybeSingle();
    if (error || !c) return;
    const { data: sub } = await db.from("subscriptions").select("tenant_id, amount, status").eq("mp_preapproval_id", preapprovalId).maybeSingle();
    if (!sub || sub.status === "cancelled") return;
    const { data: pagos, error: ec } = await db.from("subscription_payments").select("created_at")
      .eq("tenant_id", sub.tenant_id).eq("status", "approved").gte("created_at", c.created_at).order("created_at", { ascending: true }).limit(10);
    if (ec) return;
    const r = await aplicarPromo({
      canje: { id: c.id, fullAmount: c.full_amount, discountAmount: c.discount_amount, addonAmount: c.addon_amount || 0, pausedAt: c.paused_at, resumeAt: c.resume_at, resumedAt: c.resumed_at },
      cobros: pagos?.length || 0, segundoCobro: pagos?.[1] ? new Date(pagos[1].created_at) : null, esCobroNuevo, preapprovalId, precioNormal: Number(sub.amount) || 0,
    }, repo(db), mp(accessToken));
    if (r.avisos.length) {
      const { notifyPlatform, tenantLabel } = await import("@/lib/platform-alerts");
      await notifyPlatform({ kind: "payment_failed", title: "Promoción con código: revisar", body: `${await tenantLabel(db, sub.tenant_id)} (${c.code}): ${r.avisos.join(" · ")}. Se reintenta mañana.` });
    }
  } catch (e: any) {
    console.error("[promo-codigos]", e?.message || e);
  }
}
