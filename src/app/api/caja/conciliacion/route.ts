import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant, getCallerForView } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Admin y recepcion ven su propio negocio; el super admin, el negocio que esta mirando
// (?tenantId= o "viendo como"). A nadie mas se le respeta un tenantId del navegador.
async function quien(req: NextRequest, bodyTenant?: string | null) {
  const c = await getCurrentUserRoleAndTenant();
  if (!c.userId) return { ok: false, tenantId: null as string | null, userId: null as string | null };
  if (c.role === "super_admin") {
    const pedido = bodyTenant || req.nextUrl.searchParams.get("tenantId") || "";
    const t = UUID.test(pedido) ? pedido : (await getCallerForView()).tenantId;
    return { ok: !!t, tenantId: t, userId: c.userId };
  }
  const ok = c.role === "admin" || c.role === "receptionist";
  return { ok, tenantId: c.tenantId, userId: c.userId };
}
import { todayInChile } from "@/lib/utils";
import { conciliarDia } from "@/lib/mp-conciliacion";

export const dynamic = "force-dynamic";
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// GET ?date=YYYY-MM-DD → pagos de Mercado Pago de ese día que no tienen venta en re-booking.
export async function GET(req: NextRequest) {
  const me = await quien(req);
  if (!me.ok || !me.tenantId) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const date = req.nextUrl.searchParams.get("date") || todayInChile();
  if (!FECHA.test(date)) return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
  const r = await conciliarDia(me.tenantId, date);
  let profesionales: { id: string; name: string }[] = [];
  if (r.sinRegistrar.length > 0) {
    const { data } = await createAdminSupabase().from("profiles").select("id, name, role").eq("tenant_id", me.tenantId)
      .in("role", ["barber", "admin"]).order("name");
    profesionales = (data || []).map((p: any) => ({ id: p.id, name: p.name }));
  }
  return NextResponse.json({ ...r, profesionales });
}

// POST { action: "registrar" | "ignorar", date, mpPaymentId, barberId?, clientId?, paymentMethod?, nota? }
// El monto y la hora los toma el SERVIDOR desde Mercado Pago (no se confía en el navegador).
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const me = await quien(req, typeof body?.tenantId === "string" ? body.tenantId : null);
  if (!me.ok || !me.tenantId) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const tenantId = me.tenantId;
  const { action, date, mpPaymentId } = body || {};
  if (!FECHA.test(String(date)) || !mpPaymentId || !["registrar", "ignorar"].includes(action)) {
    return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  }
  const r = await conciliarDia(tenantId, date);
  if (r.faltaMigracion) return NextResponse.json({ error: "Falta aplicar la migración 207" }, { status: 409 });
  const pago = r.sinRegistrar.find((p) => p.id === String(mpPaymentId));
  if (!pago) return NextResponse.json({ error: "Ese pago ya está registrado o no existe." }, { status: 409 });
  const sb = createAdminSupabase();
  const { data: who } = await sb.from("profiles").select("name").eq("id", me.userId!).maybeSingle();

  if (action === "ignorar") {
    const nota = String(body.nota || "").slice(0, 200) || null;
    const { error } = await sb.from("mp_conciliacion_marcas").insert({
      tenant_id: tenantId, mp_payment_id: pago.id, accion: "ignorado", monto: pago.monto, nota, created_by: me.userId,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await sb.from("audit_log").insert({
      action: "mp_conciliacion_ignorar", entity_type: "mp_payment", entity_id: null,
      description: `Pago Mercado Pago $${pago.monto.toLocaleString("es-CL")} marcado como "no es venta"${nota ? `: ${nota}` : ""}`,
      metadata: { mpPaymentId: pago.id, monto: pago.monto, cuenta: pago.cuenta }, user_id: me.userId, user_name: who?.name || null, reversible: false,
    });
    return NextResponse.json({ ok: true });
  }

  // registrar: crea la venta con el monto y la hora reales del pago.
  const barberId = typeof body.barberId === "string" ? body.barberId : pago.barberId;
  if (!barberId) return NextResponse.json({ error: "Elige el profesional" }, { status: 400 });
  const { data: barber } = await sb.from("profiles").select("id, name").eq("id", barberId).eq("tenant_id", tenantId).maybeSingle();
  if (!barber) return NextResponse.json({ error: "Profesional no válido" }, { status: 400 });
  let clientId: string | null = null;
  if (typeof body.clientId === "string" && body.clientId) {
    const { data: c } = await sb.from("clients").select("id").eq("id", body.clientId).eq("tenant_id", tenantId).maybeSingle();
    clientId = c?.id || null;
  }
  const metodo = body.paymentMethod === "debit_card" || body.paymentMethod === "credit_card" || body.paymentMethod === "transfer"
    ? body.paymentMethod : pago.medio === "credit_card" ? "credit_card" : pago.medio === "debit_card" ? "debit_card" : "transfer";
  const { data: tx, error } = await sb.from("transactions").insert({
    type: "income", status: "completed", subtotal: pago.monto, discount: 0, tax: 0, total: pago.monto,
    payment_method: metodo, client_id: clientId, barber_id: barberId, tenant_id: tenantId, created_at: pago.fecha,
    tip_amount: 0, created_by: me.userId, origin: "conciliacion", prepaid_amount: 0,
    notes: `Registrada por conciliación con Mercado Pago (pago ${pago.id}${pago.tarjeta ? `, tarjeta ****${pago.tarjeta}` : ""})`,
  }).select("id").single();
  if (error || !tx) return NextResponse.json({ error: error?.message || "No se pudo registrar" }, { status: 500 });
  await sb.from("transaction_items").insert({
    transaction_id: tx.id, description: String(body.descripcion || "Cobro Mercado Pago").slice(0, 120), quantity: 1, unit_price: pago.monto, total: pago.monto,
  });
  await sb.from("mp_conciliacion_marcas").insert({
    tenant_id: tenantId, mp_payment_id: pago.id, accion: "registrado", transaction_id: tx.id, monto: pago.monto, created_by: me.userId,
  });
  await sb.from("audit_log").insert({
    action: "transaction_create", entity_type: "transaction", entity_id: tx.id,
    description: `Venta $${pago.monto.toLocaleString("es-CL")} — ${barber.name} (${metodo}) registrada por conciliación con Mercado Pago`,
    metadata: { mpPaymentId: pago.id, monto: pago.monto, conciliacion: true }, user_id: me.userId, user_name: who?.name || null, reversible: false,
  });
  return NextResponse.json({ ok: true, transactionId: tx.id });
}
