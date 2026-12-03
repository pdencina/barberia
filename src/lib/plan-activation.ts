// Activar un plan de pago en un negocio que YA existe: en prueba, con plan Lite o que canceló. Parte un período nuevo desde el pago
// (así quien viene de Lite no conserva su vencimiento a 10 años). Mensual = suscripción de Mercado Pago; anual = pago único.
import { MP_API } from "@/lib/mercadopago";

// "prepaid" = promoción de quien viene de la prueba: pago único de 2 meses con 40 % menos, cubre 3 meses (90 días).
export type Periodo = "monthly" | "annual" | "prepaid";
export interface RefActivacion { periodo: Periodo; subscriptionId: string; plan: string; profesionales: number }

export const PREFIJO_ACTIVAR = "activar:";
export const refActivacion = (r: RefActivacion) => `${PREFIJO_ACTIVAR}${r.periodo === "annual" ? "a" : r.periodo === "prepaid" ? "p" : "m"}:${r.subscriptionId}:${r.plan}:${r.profesionales}`;

export function leerRefActivacion(ref: unknown): RefActivacion | null {
  const m = /^activar:([amp]):([0-9a-fA-F-]{36}):([a-z]+):(\d{1,4})$/.exec(String(ref || ""));
  if (!m || Number(m[4]) < 1) return null;
  return { periodo: m[1] === "a" ? "annual" : m[1] === "p" ? "prepaid" : "monthly", subscriptionId: m[2], plan: m[3], profesionales: Number(m[4]) };
}

/** ¿Este negocio debe pagar por «Activar» (y no por «Mejorar plan», que cambia una suscripción ya pagada)? */
export function puedeActivar(sub: { status?: string | null; plan?: string | null } | null | undefined, planNegocio?: string | null): boolean {
  if (!sub || planNegocio === "enterprise") return false;
  return sub.status === "trial" || sub.status === "cancelled" || sub.plan === "lite";
}

/** Aplica una activación ya pagada. Repetir el mismo aviso no cambia nada. Lanza si no se pudo guardar (Mercado Pago reintenta). */
export async function aplicarActivacion(supabase: any, r: RefActivacion, pago: { preapprovalId: string | null; monto: number; accessToken: string }): Promise<{ tenantId: string } | null> {
  const { data: sub } = await supabase.from("subscriptions").select("id, tenant_id, mp_preapproval_id").eq("id", r.subscriptionId).maybeSingle();
  if (!sub) throw new Error(`activación pagada sin suscripción ${r.subscriptionId}`);
  if (pago.preapprovalId && sub.mp_preapproval_id === pago.preapprovalId) return null; // ya aplicada

  const { data: planConfig } = await supabase.from("plan_limits").select("max_branches").eq("plan", r.plan).single();
  if (!planConfig) throw new Error(`activación con plan desconocido ${r.plan}`);

  const ahora = new Date();
  const fin = new Date(ahora);
  fin.setDate(fin.getDate() + (r.periodo === "annual" ? 365 : r.periodo === "prepaid" ? 90 : 30));
  const anterior: string | null = sub.mp_preapproval_id;

  const { error: e1 } = await supabase.from("tenants")
    .update({ plan: r.plan, max_professionals: r.profesionales, max_branches: planConfig.max_branches, status: "active", trial_ends_at: null })
    .eq("id", sub.tenant_id);
  if (e1) throw new Error(e1.message);
  const { error: e2 } = await supabase.from("subscriptions").update({
    plan: r.plan, status: "active", billing_period: r.periodo === "prepaid" ? "monthly" : r.periodo, amount: Math.round(pago.monto), mp_preapproval_id: pago.preapprovalId,
    payment_gateway: "mercadopago", current_period_start: ahora.toISOString(), current_period_end: fin.toISOString(),
    grace_until: null, cancelled_at: null, renewal_reminder_stage: 0,
  }).eq("id", sub.id);
  if (e2) throw new Error(e2.message);

  // La suscripción anterior (si había) se cancela en Mercado Pago para no cobrar dos veces.
  if (anterior && anterior !== pago.preapprovalId) {
    try {
      await fetch(`${MP_API}/preapproval/${anterior}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${pago.accessToken}` },
        body: JSON.stringify({ status: "cancelled" }),
      });
    } catch (e: any) { console.error("[activar] no se pudo cancelar la suscripción anterior:", e?.message || e); }
  }
  return { tenantId: sub.tenant_id };
}
