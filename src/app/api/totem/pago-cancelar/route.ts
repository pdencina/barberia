import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { negocioDelTotem, demasiadosIntentos, ipDe, moduloDe } from "@/lib/totem";
import { barberDeCobroProductos } from "@/lib/totem-producto";
import { resolverTerminal, cerrarCobro } from "@/lib/totem-terminal";
import { confirmarPagoTotem } from "@/lib/totem-pago";

// POST {codigo, id, limpiar?}: el cliente cancela un cobro en la máquina que aún no se pagó.
// limpiar («Limpiar fila de POS»): además cancela los otros cobros pendientes que hayan quedado en esa misma máquina.
export async function POST(req: NextRequest) {
  if (demasiadosIntentos(`pagocan:${ipDe(req)}`, 20)) return NextResponse.json({ error: "Muchos intentos" }, { status: 429 });
  const supabase = createAdminSupabase();
  const body = await req.json().catch(() => ({}));
  const t = await negocioDelTotem(supabase, body.codigo);
  const id = String(body.id || "");
  if (!t || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  let rk: any = await supabase.from("kiosk_payments").select("id, status, method, external_id, appointment_id, barber_id, kind, items, device").eq("id", id).eq("tenant_id", t.id).maybeSingle();
  if (rk.error) rk = await supabase.from("kiosk_payments").select("id, status, method, external_id, appointment_id").eq("id", id).eq("tenant_id", t.id).maybeSingle();
  const kp = rk.data;
  if (!kp) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  if ((kp as any).status !== "pending") return NextResponse.json({ ok: true, estado: (kp as any).status }); // si ya se pagó, no se pisa

  if ((kp as any).method === "terminal" && (kp as any).external_id) {
    let bId: string | null = (kp as any).kind === "producto" ? barberDeCobroProductos((kp as any).items, (kp as any).barber_id) : ((kp as any).barber_id || null);
    if (!bId && (kp as any).kind !== "producto" && (kp as any).appointment_id) { const { data: ap } = await supabase.from("appointments").select("barber_id").eq("id", (kp as any).appointment_id).maybeSingle(); bId = (ap as any)?.barber_id || null; }
    const term = await resolverTerminal(supabase, t.id, bId);
    if (term && term.proveedor === "mercadopago") {
      if (body.limpiar && (kp as any).device) {
        const { data: otros } = await supabase.from("kiosk_payments").select("id, external_id, module, created_at").eq("tenant_id", t.id).eq("method", "terminal").eq("device", (kp as any).device).eq("status", "pending").neq("id", id).not("external_id", "is", null).gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString()).limit(10);
        for (const o of (otros || []) as any[]) {
          // No se toca a otra persona que esté pagando ahora mismo desde otro módulo.
          if (o.module && Number(o.module) !== moduloDe(req) && Date.now() - new Date(o.created_at).getTime() < 3 * 60_000) continue;
          const r = await cerrarCobro(term, o.external_id);
          if (r.resultado === "cancelado" || r.resultado === "rechazado") await supabase.from("kiosk_payments").update({ status: "cancelled" }).eq("id", o.id).eq("status", "pending");
        }
      }
      const c = await cerrarCobro(term, (kp as any).external_id);
      if (c.resultado === "pagado") {
        const pagado = Number(c.det?.montos?.pagado) || Number((await supabase.from("kiosk_payments").select("amount").eq("id", id).maybeSingle()).data?.amount) || 0;
        const { data: fila } = await supabase.from("kiosk_payments").select("*").eq("id", id).maybeSingle();
        await confirmarPagoTotem(supabase, fila as any, pagado, `${(fila as any).provider}:${(kp as any).external_id}`, "con tarjeta en la máquina", c.det?.tipoPago || null, { propina: c.det?.montos?.propina || 0, detalle: c.det?.montos?.detalle });
        return NextResponse.json({ ok: true, estado: "paid" });
      }
      if (c.resultado === "activo") {
        // Queda anotado por qué Mercado Pago no dejó cancelar (para no adivinar la próxima vez).
        await supabase.from("audit_log").insert({ action: "totem_cancelar_fallo", entity_type: "kiosk_payment", entity_id: id, description: `No se pudo cancelar en la máquina: ${c.motivo || "la orden sigue activa"}`.slice(0, 400), metadata: { tenantId: t.id, externalId: (kp as any).external_id } }).then(() => {}, () => {});
        // La máquina todavía puede cobrar: sigue pendiente y no se deja de mirar.
        return NextResponse.json({ ok: true, estado: "pending", error: body.limpiar ? "No se pudo limpiar desde aquí. Reinicia la máquina y toca de nuevo «Limpiar fila de POS»." : "La máquina todavía tiene el cobro activo. Toca el botón rojo en la máquina o «Limpiar fila de POS»." });
      }
    }
  }
  await supabase.from("kiosk_payments").update({ status: "cancelled" }).eq("id", id).eq("status", "pending");
  return NextResponse.json({ ok: true, estado: "cancelled" });
}
