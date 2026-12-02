import { detalleValor } from "@/lib/membresias";

// Visitas de socios por profesional en un rango de fechas, valoradas al VALOR UNITARIO de la membresía
// (el precio del mes repartido entre sus servicios según su precio normal; el prepago se divide por sus meses).
// Cuenta la visita si la cita se completó o si el socio marcó su llegada (tótem).
// No toca ventas ni caja: el dinero entró online. Se usa para la comisión del profesional.
export function valorUnitario(socio: { price: number; price_kind: string; months: number; plan_snapshot: any }, serviceId: string): number {
  const servicios = socio.plan_snapshot?.servicios || [];
  const precioMes = socio.price_kind === "prepago" ? Number(socio.price) / Math.max(1, Number(socio.months) || 1) : Number(socio.price);
  const precio = new Map<string, number>(servicios.map((s: any) => [s.service_id, Number(s.price) || 0]));
  const det = detalleValor(servicios, precioMes, (id) => precio.get(id) || 0, socio.price_kind === "prepago" ? "prepago" : "mensual");
  const fila = det.incluidos.find((f) => f.s.service_id === serviceId);
  if (fila) return fila.enMembresia;
  // Sin precios guardados: reparte en partes iguales entre las sesiones del mes.
  return det.visitas ? Math.round(precioMes / det.visitas) : 0;
}

export async function visitasSocioPorProfesional(sb: any, tenantId: string, desde: string, hasta: string): Promise<Map<string, { monto: number; visitas: number }>> {
  const out = new Map<string, { monto: number; visitas: number }>();
  const { data, error } = await sb.from("membership_bookings")
    .select("service_id, appointments!inner(barber_id, date, status, arrived_at), membership_members!inner(price, price_kind, months, plan_snapshot)")
    .eq("tenant_id", tenantId).gte("appointments.date", desde).lte("appointments.date", hasta);
  if (error) return out; // sin migraciones de membresías: no suma nada
  for (const f of data || []) {
    const a = (f as any).appointments;
    if (!a?.barber_id || !(a.status === "completed" || (a.arrived_at && a.status !== "cancelled"))) continue;
    const v = valorUnitario((f as any).membership_members, (f as any).service_id);
    const x = out.get(a.barber_id) || { monto: 0, visitas: 0 };
    out.set(a.barber_id, { monto: x.monto + v, visitas: x.visitas + 1 });
  }
  return out;
}
