import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant, resolveTenantForRequest } from "@/lib/supabase/server";
import { LEDGER_KINDS, isLedgerEnabled, type LedgerKind } from "@/lib/ledger";
import { monthStart } from "@/lib/accounting";
import { precioInterno } from "@/lib/precio-interno";
import { resumenLineas, type LineaPlanilla } from "@/lib/planilla-codigo";

// "Agregar movimiento" al libro de un profesional (solo administrador). Cada movimiento guarda quien lo
// hizo y el motivo; no se borra: se ANULA (queda en la base).

async function admin() {
  const c = await getCurrentUserRoleAndTenant();
  if (c.role !== "admin" && c.role !== "super_admin") return null;
  return c;
}

// Lista de productos que se pueden cargar a un profesional, con el precio que se le descuenta.
export async function GET(req: NextRequest) {
  const caller = await admin();
  if (!caller) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const { tenantId, denied } = await resolveTenantForRequest(new URL(req.url).searchParams.get("tenantId"));
  if (denied || !tenantId || tenantId === "ALL") return NextResponse.json({ error: "No se pudo determinar el negocio" }, { status: 400 });
  const { data, error } = await createAdminSupabase().from("products").select("*").eq("tenant_id", tenantId).eq("active", true).order("name");
  if (error) return NextResponse.json({ error: "No se pudo cargar la lista de productos" }, { status: 500 });
  const products = (data || []).filter((p: any) => (p.product_type || "sale") !== "supply")
    .map((p: any) => ({ id: p.id, name: p.name, category: p.category || "", stock: Number(p.stock) || 0, price: precioInterno(p) }));
  return NextResponse.json({ products });
}

export async function POST(req: NextRequest) {
  const caller = await admin();
  if (!caller) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const { tenantId, denied } = await resolveTenantForRequest(body?.tenantId);
  if (denied || !tenantId || tenantId === "ALL") return NextResponse.json({ error: "No se pudo determinar el negocio" }, { status: 400 });

  const supabase = createAdminSupabase();
  if (!(await isLedgerEnabled(supabase, tenantId))) {
    return NextResponse.json({ error: "El libro de movimientos no esta activado para este negocio." }, { status: 409 });
  }

  const kind = body?.kind as LedgerKind;
  const month = monthStart(`${body?.year}-${String(body?.month).padStart(2, "0")}`);
  let amount = Math.round(Number(body?.amount));
  let reason = String(body?.reason || "").trim();

  // Productos elegidos de la lista: el monto y el motivo los arma el servidor con sus precios; el stock se descuenta.
  const lines: LineaPlanilla[] = [];
  const stock = new Map<string, number>();
  const items: any[] = Array.isArray(body?.items) ? body.items : [];
  if (items.length > 0) {
    if ((kind !== "consumable" && kind !== "payroll_discount") || items.length > 30) return NextResponse.json({ error: "Revisa los productos." }, { status: 400 });
    const wanted = new Map<string, number>();
    for (const it of items) {
      const q = Number(it?.quantity);
      if (typeof it?.productId !== "string" || !Number.isInteger(q) || q < 1 || q > 100) return NextResponse.json({ error: "Revisa las cantidades." }, { status: 400 });
      wanted.set(it.productId, (wanted.get(it.productId) || 0) + q);
    }
    for (const [productId, quantity] of Array.from(wanted.entries())) {
      const { data: prod } = await supabase.from("products").select("*").eq("id", productId).eq("tenant_id", tenantId).eq("active", true).maybeSingle();
      if (!prod || ((prod as any).product_type || "sale") === "supply") return NextResponse.json({ error: "Producto no encontrado" }, { status: 404 });
      if (Number(prod.stock) < quantity) return NextResponse.json({ error: `De ${prod.name} solo quedan ${prod.stock} en stock.` }, { status: 409 });
      const unit = precioInterno(prod as any);
      stock.set(prod.id, Number(prod.stock));
      lines.push({ product_id: prod.id, product_name: prod.name, quantity, unit_price: unit, total: unit * quantity });
    }
    amount = lines.reduce((s, l) => s + l.total, 0);
    reason = `${resumenLineas(lines)}${reason ? ` (${reason})` : ""}`;
  }
  if (!(kind in LEDGER_KINDS) || !month || !Number.isFinite(amount) || amount <= 0 || !body?.barberId) {
    return NextResponse.json({ error: "Revisa el tipo, el monto y el profesional." }, { status: 400 });
  }
  if (!reason) return NextResponse.json({ error: "Escribe el motivo del movimiento." }, { status: 400 });
  // Solo el movimiento manual deja elegir el signo; el resto sigue la regla de su tipo.
  const effect: 1 | -1 = kind === "manual" ? (Number(body?.effect) === -1 ? -1 : 1) : LEDGER_KINDS[kind].effect;

  // El profesional debe ser de este negocio.
  const { data: pro } = await supabase.from("profiles").select("id").eq("id", body.barberId).eq("tenant_id", tenantId).maybeSingle();
  if (!pro) return NextResponse.json({ error: "Profesional no encontrado" }, { status: 404 });

  const { data: me } = await supabase.from("profiles").select("name").eq("id", caller.userId).maybeSingle();
  const { data, error } = await supabase.from("professional_ledger").insert({
    tenant_id: tenantId, barber_id: body.barberId, month, kind, amount, effect, reason,
    created_by: caller.userId, created_by_name: me?.name || null,
  }).select("id").single();
  if (error) return NextResponse.json({ error: "Falta aplicar la migracion 091 en la base de datos." }, { status: 409 });
  // El movimiento ya quedo anotado: ahora el inventario. Si algo falla, se avisa.
  let stockError = false;
  for (const l of lines) {
    const up = await supabase.from("products").update({ stock: stock.get(l.product_id)! - l.quantity }).eq("id", l.product_id).eq("tenant_id", tenantId);
    const mov = await supabase.from("inventory_movements").insert({
      product_id: l.product_id, type: "out_use", quantity: l.quantity, barber_id: body.barberId, tenant_id: tenantId, status: "approved",
      notes: `Descuento por planilla - cargado desde Comisiones`,
    });
    if (up.error || mov.error) stockError = true;
  }
  return NextResponse.json({ success: true, id: data.id, stockError });
}

// Anular un movimiento del libro.
export async function DELETE(req: NextRequest) {
  const caller = await admin();
  if (!caller) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const { searchParams } = new URL(req.url);
  const { tenantId, denied } = await resolveTenantForRequest(searchParams.get("tenantId"));
  const id = searchParams.get("id");
  if (denied || !tenantId || tenantId === "ALL" || !id) return NextResponse.json({ error: "Datos no validos" }, { status: 400 });

  const supabase = createAdminSupabase();
  const { data: me } = await supabase.from("profiles").select("name").eq("id", caller.userId).maybeSingle();
  const { data, error } = await supabase.from("professional_ledger")
    .update({ status: "cancelled", cancelled_by_name: me?.name || null, cancelled_at: new Date().toISOString() })
    .eq("id", id).eq("tenant_id", tenantId).eq("status", "active").select("id");
  if (error || !data || data.length === 0) return NextResponse.json({ error: "Movimiento no encontrado" }, { status: 404 });
  return NextResponse.json({ success: true });
}
