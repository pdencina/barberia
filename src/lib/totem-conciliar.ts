// Red de seguridad del tótem: todo cobro enviado a la máquina que no terminó en venta se vuelve a preguntar al proveedor.
// Si resulta PAGADO (aunque el sistema lo hubiera dado por cancelado o fallido) se registra la venta con la fecha del cobro y se avisa.
// Si la cita o el cliente ya tienen una venta ese día no se registra otra: se avisa para revisar un posible cobro doble.
import { resolverTerminal, consultarCobroDetalle } from "@/lib/totem-terminal";
import { confirmarPagoTotem } from "@/lib/totem-pago";
import { citasYaCobradas } from "@/lib/totem-citas";
import { barberDeCobroProductos } from "@/lib/totem-producto";
import { notify } from "@/lib/notify";

export const MINUTOS_DE_ESPERA = 3; // antes de eso la pantalla del tótem todavía está preguntando

export interface Revision { revisados: number; registrados: number; porRevisar: number }

export async function conciliarCobrosTotem(supabase: any, o: { dias?: number; ahora?: number } = {}): Promise<Revision> {
  const ahora = o.ahora ?? Date.now();
  const desde = new Date(ahora - (o.dias ?? 3) * 86400_000).toISOString();
  const hasta = new Date(ahora - MINUTOS_DE_ESPERA * 60_000).toISOString();
  const out: Revision = { revisados: 0, registrados: 0, porRevisar: 0 };
  const { data, error } = await supabase.from("kiosk_payments").select("*")
    .eq("method", "terminal").in("status", ["pending", "cancelled", "failed"]).not("external_id", "is", null)
    .gte("created_at", desde).lte("created_at", hasta).order("checked_at", { ascending: true, nullsFirst: true }).limit(60);
  if (error) throw new Error(error.message);

  for (const kp of (data || []) as any[]) {
    try {
      let barberId: string | null = kp.kind === "producto" ? barberDeCobroProductos(kp.items, kp.barber_id) : kp.barber_id || null;
      let cita: any = null;
      if (kp.appointment_id) ({ data: cita } = await supabase.from("appointments").select("id, client_id, date, barber_id").eq("id", kp.appointment_id).maybeSingle());
      if (!barberId && kp.kind !== "producto") barberId = cita?.barber_id || null;
      const term = await resolverTerminal(supabase, kp.tenant_id, barberId);
      if (!term) continue;
      const det = await consultarCobroDetalle(term, kp.external_id);
      out.revisados++;
      await supabase.from("kiosk_payments").update({ checked_at: new Date(ahora).toISOString() }).eq("id", kp.id);
      if (det.estado !== "approved") continue;

      const yaCobrada = cita ? (await citasYaCobradas(supabase, kp.tenant_id, [{ id: cita.id, client_id: cita.client_id, date: cita.date, status: "completed" }])).has(cita.id) : false;
      const pagado = Number(det.montos?.pagado) > 0 ? Number(det.montos!.pagado) : Number(kp.amount);
      if (yaCobrada) {
        // Se marca pagado sin venta nueva, para avisar una sola vez.
        const { data: marcado } = await supabase.from("kiosk_payments").update({ status: "paid", paid_amount: Math.round(pagado), paid_at: kp.created_at, sale_status: "duplicate" }).eq("id", kp.id).neq("status", "paid").select("id").maybeSingle();
        if (!marcado) continue;
        out.porRevisar++;
        await notify({ tenantId: kp.tenant_id, kind: "kiosk_payment", roles: ["admin"], title: "Revisa un posible cobro doble",
          body: `La máquina cobró $${Math.round(pagado).toLocaleString("es-CL")} desde el tótem y ese cliente ya tenía una venta ese día. No registré otra: revisa en Mercado Pago.`, url: "/dashboard/caja" }).catch(() => {});
        continue;
      }
      const nuevo = await confirmarPagoTotem(supabase, kp, pagado, `${kp.provider}:${kp.external_id}`, "con tarjeta en la máquina", det.tipoPago || null, { propina: det.montos?.propina || 0, detalle: det.montos?.detalle });
      if (!nuevo) continue;
      out.registrados++;
      // La venta queda con la fecha del cobro, no la de la revisión (billetera, caja y cierre del día correcto).
      const { data: ya } = await supabase.from("kiosk_payments").select("transaction_id").eq("id", kp.id).maybeSingle();
      await supabase.from("kiosk_payments").update({ paid_at: kp.created_at }).eq("id", kp.id);
      if (ya?.transaction_id) await supabase.from("transactions").update({ created_at: kp.created_at }).eq("id", ya.transaction_id);
    } catch (e: any) {
      console.error("[tótem] conciliar", kp.id, e?.message || e);
    }
  }
  return out;
}
