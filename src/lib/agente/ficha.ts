// Ficha rápida de con quién se está hablando: nombre, próximas horas y de dónde llegó. Todo "mejor esfuerzo": si algo falla, esa parte sale vacía.
import { formatPhoneCL } from "../phone";
import { ahoraChile } from "./disponibilidad";

export interface FichaContacto {
  cliente: string | null;
  /** Horas desde hoy en adelante: inicio = "YYYY-MM-DDTHH:mm" (hora de Chile). */
  proximas: { inicio: string; profesional: string; estado: string }[];
  interesado: { tema: string; primeraVez: string; origen: string | null; mensajes: number } | null;
}
const uno = (x: any) => (Array.isArray(x) ? x[0] : x);

export async function fichaDelContacto(db: any, tenantId: string, telefono: string | null): Promise<FichaContacto> {
  const f: FichaContacto = { cliente: null, proximas: [], interesado: null };
  const tel = (telefono ?? "").replace(/\D/g, "");
  if (tel.length < 8) return f;
  try {
    const variantes = Array.from(new Set([tel, `+${tel}`, formatPhoneCL(tel), tel.replace(/^56/, "")]));
    const cl = await db.from("clients").select("id,name,phone").eq("tenant_id", tenantId).in("phone", variantes).limit(10);
    const clientes = (cl.data ?? []) as { id: string; name: string }[];
    if (clientes[0]) f.cliente = String(clientes[0].name ?? "") || null;
    if (clientes.length) {
      const hoy = ahoraChile(Date.now()).fecha;
      const ap = await db.from("appointments").select("start_time,status,barber:profiles!barber_id(name)").eq("tenant_id", tenantId).in("client_id", clientes.map((c) => c.id)).gte("start_time", hoy).in("status", ["scheduled", "confirmed"]).order("start_time", { ascending: true }).limit(3);
      f.proximas = ((ap.data ?? []) as any[]).map((a) => ({ inicio: String(a.start_time).slice(0, 16).replace(" ", "T"), profesional: String(uno(a.barber)?.name ?? "—"), estado: a.status === "confirmed" ? "confirmada" : "agendada" }));
    }
  } catch { /* sin datos de cliente */ }
  try {
    const l = await db.from("agent_leads").select("tema,primera_vez,origen,mensajes").eq("tenant_id", tenantId).eq("telefono", tel).maybeSingle();
    if (l.data) f.interesado = { tema: String(l.data.tema), primeraVez: String(l.data.primera_vez), origen: l.data.origen ?? null, mensajes: Number(l.data.mensajes ?? 1) };
    else {
      const l2 = await db.from("agent_leads").select("tema,primera_vez,mensajes").eq("tenant_id", tenantId).eq("telefono", tel).maybeSingle(); // sin la migración 197
      if (l2.data) f.interesado = { tema: String(l2.data.tema), primeraVez: String(l2.data.primera_vez), origen: null, mensajes: Number(l2.data.mensajes ?? 1) };
    }
  } catch { /* sin lista de interesados */ }
  return f;
}
