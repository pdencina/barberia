// Horas próximas de quien escribe, por su número (últimos 8 dígitos). Solo lectura y siempre dentro del negocio.
import { paredSantiago } from "@/lib/agente/recordatorios-whatsapp";
import type { CitaPropia } from "@/lib/agente/cerebro";

export async function citasPorTelefono(db: any, tenantId: string, telefono: string): Promise<CitaPropia[] | null> {
  const cola = telefono.replace(/\D/g, "").slice(-8);
  if (cola.length < 8) return null;
  const cl = await db.from("clients").select("id,phone").eq("tenant_id", tenantId).ilike("phone", `%${cola.split("").join("%")}%`).limit(50);
  if (cl.error) return null;
  const ids = ((cl.data ?? []) as any[]).filter((c) => String(c.phone ?? "").replace(/\D/g, "").endsWith(cola)).map((c) => c.id);
  if (!ids.length) return [];
  // Desde el comienzo de hoy: quien escribe "ya llegué" puede tener una hora que empezó hace minutos.
  const r = await db.from("appointments").select("date,start_time,barber:profiles!barber_id(name),services:appointment_services(service:services(name))")
    .eq("tenant_id", tenantId).in("client_id", ids).gte("date", paredSantiago(Date.now()).slice(0, 10)).in("status", ["scheduled", "confirmed"]).order("start_time", { ascending: true }).limit(5);
  if (r.error) return null;
  const uno = (x: any) => (Array.isArray(x) ? x[0] : x);
  return ((r.data ?? []) as any[]).map((a) => ({ profesional: String(uno(a.barber)?.name ?? "tu profesional"), fecha: String(a.date).slice(0, 10), hora: String(a.start_time).slice(11, 16), servicio: (a.services ?? []).map((s: any) => String(uno(s.service)?.name ?? "").trim()).filter(Boolean).join(", ") }));
}
