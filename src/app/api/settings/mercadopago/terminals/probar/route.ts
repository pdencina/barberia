import { NextRequest, NextResponse } from "next/server";
import { maquinaConToken } from "@/lib/mp-terminal-servidor";

export const dynamic = "force-dynamic";
const MONTO = 100; // cobro de prueba fijo, a la cuenta del propio negocio. No se registra como venta.

const pedir = (token: string, ruta: string, init: RequestInit = {}) => fetch(`https://api.mercadopago.com${ruta}`, {
  ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(init.headers || {}) }, cache: "no-store", signal: AbortSignal.timeout(15000),
}).catch(() => null);

// POST { terminalId, tenantId }: envía $100 a la máquina. POST { ..., cancelar: orderId }: lo cancela.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({} as any));
  const m = await maquinaConToken(body.terminalId, body.tenantId);
  if (!m.ok) return m.response || NextResponse.json({ error: m.error }, { status: m.status });

  // Solo se toca una orden que sea de esta máquina.
  const deLaMaquina = async (orderId: string) => !!(await m.sb.from("mp_payment_intents").select("id").eq("mp_payment_id", orderId).eq("device_id", m.deviceId).maybeSingle()).data;

  if (body.cancelar) {
    const id = String(body.cancelar);
    if (!(await deLaMaquina(id))) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    const r = await pedir(m.token, `/v1/orders/${encodeURIComponent(id)}/cancel`, { method: "POST", headers: { "X-Idempotency-Key": `cancel-${id}-${Date.now()}`, "x-allow-cancelable-status": "at_terminal" } });
    if (!r?.ok) return NextResponse.json({ error: "No se pudo cancelar desde aquí: cancélalo en la máquina." }, { status: 400 });
    await m.sb.from("mp_payment_intents").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("mp_payment_id", id);
    return NextResponse.json({ ok: true });
  }

  const ref = `prueba-${m.terminalId.slice(0, 8)}-${Date.now()}`;
  const r = await pedir(m.token, "/v1/orders", {
    method: "POST", headers: { "X-Idempotency-Key": ref },
    body: JSON.stringify({ type: "point", external_reference: ref, transactions: { payments: [{ amount: String(MONTO) }] }, config: { point: { terminal_id: m.deviceId } }, description: "Prueba re-booking" }),
  });
  if (!r) return NextResponse.json({ error: "Mercado Pago no respondió. Intenta de nuevo." }, { status: 502 });
  const d = await r.json().catch(() => ({} as any));
  if (!r.ok || !d?.id) {
    console.error("[terminal/probar]", r.status, JSON.stringify(d).slice(0, 400));
    const detalle = d?.errors?.[0]?.message || d?.message || d?.error || "";
    return NextResponse.json({ error: `Mercado Pago no envió el cobro a la máquina${detalle ? `: ${detalle}` : ""}. Revisa que esté prendida, con internet y en modo Punto de Venta.` }, { status: 400 });
  }
  await m.sb.from("mp_payment_intents").insert({ barber_id: m.userId, amount: MONTO, status: "pending", mp_payment_id: d.id, mp_external_reference: ref, device_id: m.deviceId });
  return NextResponse.json({ ok: true, orderId: d.id });
}

// GET ?terminalId&tenantId&orderId: ¿ya se pagó?
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const m = await maquinaConToken(q.get("terminalId"), q.get("tenantId"));
  if (!m.ok) return m.response || NextResponse.json({ error: m.error }, { status: m.status });
  const id = q.get("orderId") || "";
  const { data: fila } = await m.sb.from("mp_payment_intents").select("id").eq("mp_payment_id", id).eq("device_id", m.deviceId).maybeSingle();
  if (!fila) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const r = await pedir(m.token, `/v1/orders/${encodeURIComponent(id)}`);
  const d = r?.ok ? await r.json().catch(() => null) : null;
  if (!d) return NextResponse.json({ status: "pending" });
  const pago = d.transactions?.payments?.[0]?.status;
  let status = "pending";
  if (d.status === "processed" || d.status === "closed") status = pago === "approved" || pago === "processed" ? "approved" : pago === "rejected" || pago === "cancelled" ? "rejected" : "pending";
  else if (d.status === "expired" || d.status === "cancelled" || d.status === "canceled") status = "cancelled";
  else if (d.status === "failed") status = "rejected";
  if (status !== "pending") await m.sb.from("mp_payment_intents").update({ status, updated_at: new Date().toISOString() }).eq("mp_payment_id", id);
  return NextResponse.json({ status });
}
