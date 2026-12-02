import { hoyChile, primerNombre } from "@/lib/totem";

// Tótem: el socio marca su llegada con su código de membresía (6 caracteres). No hay cobro: ya pagó online.
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const codigoSocio = (raw: unknown) => String(raw ?? "").toUpperCase().split("").filter((c) => ALFABETO.includes(c)).join("");

// Citas de HOY de membresía de ese socio (activo) en ese negocio.
export async function citasSocioHoy(sb: any, tenantId: string, codigo: string) {
  const { data: s } = await sb.from("membership_members").select("id, client_name, status, plan_snapshot").eq("tenant_id", tenantId).eq("member_code", codigo).maybeSingle();
  if (!s) return { socio: null, citas: [] as any[] };
  const { data: filas } = await sb.from("membership_bookings")
    .select("appointment_id, appointments(id, date, start_time, status, arrived_at, barber_id, barber:profiles!barber_id(name), appointment_services(services(name)))")
    .eq("member_id", s.id);
  const hoy = hoyChile();
  const citas = (filas || []).map((f: any) => f.appointments).filter((a: any) => a && a.date === hoy && ["scheduled", "confirmed", "in_progress"].includes(a.status));
  return { socio: s, citas };
}

export function citaParaTotem(a: any, s: any, codigo: string) {
  return {
    id: a.id, saldo: 0, promo: null, barberId: a.barber_id || null, fecha: null,
    hora: String(a.start_time || "").slice(11, 16),
    servicio: (a.appointment_services || []).map((x: any) => x.services?.name).filter(Boolean).join(" + ") || "Tu cita",
    profesional: a.barber?.name || "", cliente: primerNombre(s.client_name), llego: !!a.arrived_at, completada: false,
    code: codigo, membresia: s.plan_snapshot?.name || "Membresía",
  };
}
