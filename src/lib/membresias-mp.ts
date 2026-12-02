import { createHmac, randomInt, timingSafeEqual } from "crypto";

// Membresías: cobro con la cuenta de Mercado Pago DEL NEGOCIO.
//  - Mensual: suscripción (Preapproval). Mercado Pago cobra solo cada mes.
//  - Prepago: un solo pago (Checkout Pro / Preferences).
// No se confía en avisos ni en el navegador: el estado siempre se vuelve a consultar a Mercado Pago
// con el token del negocio (sincronizarSocio). Así funciona aunque un aviso no llegue.

const API = "https://api.mercadopago.com";
export const baseUrl = () => (process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://www.re-booking.cl").replace(/\/$/, "");

const secreto = () => process.env.DEPOSIT_WEBHOOK_SECRET || process.env.PIN_PEPPER || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
export const firmar = (texto: string) => createHmac("sha256", secreto()).update(`membresia:${texto}`).digest("hex").slice(0, 32);
export function firmaOk(texto: string | null | undefined, firma: string | null | undefined) {
  if (!texto || !firma || !secreto()) return false;
  const a = Buffer.from(firmar(texto)), b = Buffer.from(String(firma));
  return a.length === b.length && timingSafeEqual(a, b);
}

// Código de cliente: 6 caracteres sin letras que se confunden (0/O, 1/I/L).
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const nuevoCodigo = () => Array.from({ length: 6 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");

const sumarMeses = (d: Date, n: number) => { const x = new Date(d); x.setMonth(x.getMonth() + n); return x; };

async function mp(token: string, ruta: string, init?: RequestInit) {
  const r = await fetch(`${API}${ruta}`, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(init?.headers || {}) }, cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, d };
}

export interface Socio { id: string; tenant_id: string; client_name: string; client_email: string; price_kind: "mensual" | "prepago"; months: number; price: number; status: string; mp_preapproval_id: string | null; started_at: string | null; period_end: string | null; min_until: string | null; plan_snapshot: any }

// Crea el cobro y devuelve el link de Mercado Pago.
export async function crearCobro(token: string, s: Socio, nombrePlan: string, nombreNegocio: string): Promise<{ url: string; preapprovalId?: string } | { error: string }> {
  const volver = `${baseUrl()}/membresias/resultado?m=${s.id}&s=${firmar(s.id)}`;
  if (s.price_kind === "mensual") {
    const { ok, d } = await mp(token, "/preapproval", {
      method: "POST",
      body: JSON.stringify({
        reason: `${nombrePlan} · ${nombreNegocio}`.slice(0, 120),
        external_reference: s.id,
        payer_email: s.client_email,
        back_url: volver,
        status: "pending",
        auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: Number(s.price), currency_id: "CLP" },
      }),
    });
    if (!ok || !d.init_point) { console.error("[membresias] preapproval", d); return { error: d?.message || "Mercado Pago no aceptó la suscripción" }; }
    return { url: d.init_point, preapprovalId: d.id };
  }
  const { ok, d } = await mp(token, "/checkout/preferences", {
    method: "POST",
    body: JSON.stringify({
      items: [{ title: `${nombrePlan} · ${s.months} meses`.slice(0, 120), quantity: 1, currency_id: "CLP", unit_price: Number(s.price) }],
      payer: { name: s.client_name, email: s.client_email },
      back_urls: { success: volver, failure: volver, pending: volver },
      auto_return: "approved",
      external_reference: s.id,
      notification_url: `${baseUrl()}/api/webhooks/membresias?t=${s.tenant_id}&s=${firmar(s.tenant_id)}`,
      statement_descriptor: nombreNegocio.slice(0, 22),
    }),
  });
  if (!ok || !d.init_point) { console.error("[membresias] preference", d); return { error: d?.message || "Mercado Pago no aceptó el cobro" }; }
  return { url: d.init_point };
}

// Pregunta a Mercado Pago cómo está el socio y deja la base al día. Repetirlo no hace daño.
export async function sincronizarSocio(sb: any, token: string, s: Socio): Promise<string> {
  const ahora = new Date();
  const pagos: Array<{ id: string; amount: number; status: string; fecha: string | null }> = [];
  let estado = s.status;
  let preapprovalId = s.mp_preapproval_id;

  if (s.price_kind === "mensual") {
    let pre: any = null;
    if (preapprovalId) pre = (await mp(token, `/preapproval/${preapprovalId}`)).d;
    if (!pre?.id) {
      const r = await mp(token, `/preapproval/search?external_reference=${encodeURIComponent(s.id)}`);
      pre = (r.d?.results || [])[0] || null;
    }
    if (pre?.id) {
      preapprovalId = pre.id;
      const r = await mp(token, `/authorized_payments/search?preapproval_id=${encodeURIComponent(pre.id)}`);
      for (const p of r.d?.results || []) {
        const st = p?.payment?.status || p?.status;
        if (p?.payment?.id || p?.id) pagos.push({ id: String(p.payment?.id || p.id), amount: Number(p.transaction_amount) || Number(s.price), status: String(st || ""), fecha: p.date_created || p.debit_date || null });
      }
      const aprobados = pagos.filter((p) => p.status === "approved");
      if (pre.status === "cancelled") estado = "cancelled";
      else if (pre.status === "authorized") estado = aprobados.length || s.status === "active" ? "active" : "pending";
      else if (pre.status === "paused") estado = "past_due";
      if (estado === "active" && pagos.length && pagos[0].status === "rejected") estado = "past_due";
    }
  } else {
    const r = await mp(token, `/v1/payments/search?external_reference=${encodeURIComponent(s.id)}&sort=date_created&criteria=desc`);
    for (const p of r.d?.results || []) pagos.push({ id: String(p.id), amount: Number(p.transaction_amount) || 0, status: String(p.status), fecha: p.date_approved || p.date_created || null });
    if (pagos.some((p) => p.status === "approved") && estado === "pending") estado = "active";
  }

  for (const p of pagos) {
    await sb.from("membership_payments").upsert({ member_id: s.id, tenant_id: s.tenant_id, mp_payment_id: p.id, amount: p.amount, status: p.status, paid_at: p.status === "approved" ? p.fecha : null }, { onConflict: "mp_payment_id" });
  }

  const ultimoPago = pagos.filter((p) => p.status === "approved" && p.fecha).map((p) => new Date(p.fecha!)).sort((a, b) => b.getTime() - a.getTime())[0];
  const cambios: any = { status: estado, mp_preapproval_id: preapprovalId, last_checked_at: ahora.toISOString(), updated_at: ahora.toISOString() };
  if (estado === "active" && !s.started_at) {
    const inicio = ultimoPago || ahora;
    cambios.started_at = inicio.toISOString();
    const minimo = Number(s.plan_snapshot?.settings?.mesesMinimos) || 1;
    cambios.min_until = sumarMeses(inicio, Math.max(minimo, s.price_kind === "prepago" ? s.months : 1)).toISOString();
  }
  if (ultimoPago) {
    cambios.period_start = ultimoPago.toISOString();
    cambios.period_end = sumarMeses(ultimoPago, s.price_kind === "prepago" ? s.months : 1).toISOString();
  }
  const fin = cambios.period_end || s.period_end;
  if (s.price_kind === "prepago" && estado === "active" && fin && new Date(fin) < ahora) cambios.status = "expired";
  await sb.from("membership_members").update(cambios).eq("id", s.id);

  if (cambios.status === "active" && s.status !== "active") await enlazarCliente(sb, s);
  return cambios.status;
}

// Al activarse, el socio queda unido a su ficha de cliente (la busca por correo; si no existe, la crea).
async function enlazarCliente(sb: any, s: Socio) {
  const { data: m } = await sb.from("membership_members").select("client_id, client_phone").eq("id", s.id).single();
  if (m?.client_id) return;
  const { data: c } = await sb.from("clients").select("id").eq("tenant_id", s.tenant_id).ilike("email", s.client_email).limit(1).maybeSingle();
  let id = c?.id;
  if (!id) {
    const r = await sb.from("clients").insert({ tenant_id: s.tenant_id, name: s.client_name, email: s.client_email, phone: m?.client_phone || null }).select("id").single();
    id = r.data?.id;
  }
  if (id) await sb.from("membership_members").update({ client_id: id }).eq("id", s.id);
}

export async function cancelarEnMp(token: string, preapprovalId: string) {
  const { ok, d } = await mp(token, `/preapproval/${preapprovalId}`, { method: "PUT", body: JSON.stringify({ status: "cancelled" }) });
  return ok ? null : d?.message || "Mercado Pago no permitió cancelar";
}
