import { aHoraPared } from "@/lib/cancel-reasons";
import { AJUSTES_VACIOS, limpiarAjustes, type AjustesPlan } from "@/lib/membresias";
import type { Contexto } from "@/lib/membresias-reglas";

// Arma el contexto de reglas de un socio desde la base (período pagado, sus citas de membresía, ajustes del plan que compró).
const fechaChile = (iso: string | null) => (iso ? aHoraPared(new Date(iso)).toISOString().slice(0, 10) : "");
const sumarMes = (f: string, n: number) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };

export async function contexto(sb: any, s: any): Promise<{ ctx: Contexto; ajustes: AjustesPlan; citas: any[] }> {
  const hoy = aHoraPared(new Date()).toISOString().slice(0, 10);
  const lim = limpiarAjustes(s.plan_snapshot?.settings);
  const ajustes = typeof lim === "string" ? AJUSTES_VACIOS : lim;
  const inicio = fechaChile(s.period_start || s.started_at) || hoy;
  const fin = s.period_end ? fechaChile(s.period_end) : sumarMes(inicio, s.price_kind === "prepago" ? s.months : 1);
  const { data: filas } = await sb.from("membership_bookings")
    .select("id, service_id, appointment_id, appointments(id, date, start_time, end_time, status, barber_id, barber:profiles!barber_id(name))")
    .eq("member_id", s.id);
  const citas = (filas || []).filter((f: any) => f.appointments && !["cancelled", "no_show_cancelled"].includes(f.appointments.status));
  const ctx: Contexto = {
    ajustes, kind: s.price_kind, periodoInicio: inicio, periodoFin: fin, hoy,
    servicios: s.plan_snapshot?.servicios || [],
    citas: citas.map((f: any) => ({ id: f.appointment_id, fecha: f.appointments.date, serviceId: f.service_id, estado: f.appointments.status, pasada: f.appointments.status === "completed" || f.appointments.date < hoy })),
  };
  return { ctx, ajustes, citas };
}

