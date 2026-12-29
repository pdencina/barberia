// Qué anuncio de Meta trajo a cada persona al WhatsApp y qué pasó después: vio horas, reservó, asistió y pagó.
// Solo se guarda el número del anuncio y su titular; nunca el identificador del clic (ctwa_clid). Todo es "mejor esfuerzo": no puede romper la atención.
import { temaDe } from "./interesados";

export interface Anuncio { anuncioId: string; tipo: string; titular: string | null }
/** Los recordatorios de reserva se miden con el mismo embudo, aparte de los anuncios. */
export const TIPO_SEGUIMIENTO = "seguimiento";
/** Una reserva cuenta para el anuncio si se hizo hasta 7 días después de llegar por él. */
export const DIAS_ATRIBUCION = 7;
const VENTANA = DIAS_ATRIBUCION * 86400000;

export function anuncioDeReferral(ref: unknown): Anuncio | null {
  if (!ref || typeof ref !== "object") return null;
  const r = ref as Record<string, unknown>;
  if (r.source_type !== "ad" && r.source_type !== "post") return null;
  const titular = typeof r.headline === "string" ? r.headline.replace(/\s+/g, " ").trim().slice(0, 100) : "";
  return { anuncioId: /^\d{1,40}$/.test(String(r.source_id ?? "")) ? String(r.source_id) : "", tipo: r.source_type, titular: titular || null };
}
/** Mapa id de mensaje -> anuncio, tomado del aviso crudo de Meta. */
export function anunciosDelAviso(payload: unknown): Map<string, Anuncio> {
  const m = new Map<string, Anuncio>();
  try {
    for (const e of (payload as any)?.entry ?? []) for (const c of e?.changes ?? []) for (const msg of c?.value?.messages ?? []) {
      const a = anuncioDeReferral(msg?.referral); if (a && typeof msg?.id === "string") m.set(msg.id, a);
    }
  } catch { /* sin anuncio */ }
  return m;
}
const digitos = (t: string | null) => (t ?? "").replace(/\D/g, "").slice(0, 15);

export async function registrarEntradaAnuncio(db: any, r: { tenantId: string; telefono: string | null; texto: string; anuncio: Anuncio; ahora?: number }): Promise<void> {
  try {
    const telefono = digitos(r.telefono); if (telefono.length < 8) return;
    await db.from("agent_ad_entradas").insert({ tenant_id: r.tenantId, telefono, anuncio_id: r.anuncio.anuncioId, tipo: r.anuncio.tipo, titular: r.anuncio.titular, tema: temaDe(r.texto), llegada: new Date(r.ahora ?? Date.now()).toISOString() });
  } catch { /* sin la migración 226 */ }
}
/** Se le mostraron horas a quien llegó por un anuncio en los últimos 7 días (solo la primera vez). */
export async function anotarVioHoras(db: any, tenantId: string, telefono: string, ahora = Date.now()): Promise<void> {
  try {
    await db.from("agent_ad_entradas").update({ vio_horas: new Date(ahora).toISOString() }).eq("tenant_id", tenantId).eq("telefono", digitos(telefono)).is("vio_horas", null).gte("llegada", new Date(ahora - VENTANA).toISOString());
  } catch { /* extra */ }
}

export interface EntradaFila { telefono: string; anuncio_id: string; titular: string | null; tipo: string; tema: string; llegada: string; vio_horas: string | null }
export interface ClienteFila { id: string; phone: string | null; created_at: string }
export interface CitaFila { id: string; client_id: string; status: string; created_at: string; source: string | null; servicios: string[] }
export interface VentaFila { appointment_id: string | null; total: unknown }
export interface ResultadoAnuncio {
  clave: string; nombre: string; escribieron: number; nuevos: number; curso: number; vieronHoras: number; reservaron: number; reservaronNuevos: number;
  reservas: number; porWhatsapp: number; atendidas: number; anuladas: number; pendientes: number; plata: number; servicios: { nombre: string; reservados: number }[];
}
const cola = (t: unknown) => String(t ?? "").replace(/\D/g, "").slice(-8);

/** Puro. Cada persona cuenta una vez por anuncio; cada cita, solo para el último anuncio por el que llegó antes de reservar. */
export function resumirEmbudo(entradas: EntradaFila[], clientes: ClienteFila[], citas: CitaFila[], ventas: VentaFila[]): ResultadoAnuncio[] {
  const fichas = new Map<string, ClienteFila[]>(), citasDe = new Map<string, CitaFila[]>(), cobrado = new Map<string, number>();
  for (const c of clientes) { const k = cola(c.phone); if (k.length === 8) fichas.set(k, [...(fichas.get(k) ?? []), c]); }
  for (const c of citas) citasDe.set(c.client_id, [...(citasDe.get(c.client_id) ?? []), c]);
  for (const v of ventas) if (v.appointment_id) cobrado.set(v.appointment_id, (cobrado.get(v.appointment_id) ?? 0) + (Number(v.total) || 0));
  const claveDe = (e: EntradaFila) => e.anuncio_id || `t:${e.titular ?? ""}`;
  const grupos = new Map<string, EntradaFila[]>(), porTel = new Map<string, EntradaFila[]>();
  for (const e of entradas.slice().sort((a, b) => Date.parse(a.llegada) - Date.parse(b.llegada))) { const k = claveDe(e), t = cola(e.telefono); grupos.set(k, [...(grupos.get(k) ?? []), e]); porTel.set(t, [...(porTel.get(t) ?? []), e]); }
  const salida: ResultadoAnuncio[] = [];
  grupos.forEach((es, clave) => {
    const titular = es.slice().reverse().find((e) => e.titular)?.titular;
    const r: ResultadoAnuncio = { clave, nombre: titular ?? (es[0].anuncio_id ? `Anuncio …${es[0].anuncio_id.slice(-6)}` : es[0].tipo === "post" ? "Publicación" : "Anuncio sin nombre"), escribieron: 0, nuevos: 0, curso: 0, vieronHoras: 0, reservaron: 0, reservaronNuevos: 0, reservas: 0, porWhatsapp: 0, atendidas: 0, anuladas: 0, pendientes: 0, plata: 0, servicios: [] };
    for (const tel of Array.from(new Set(es.map((e) => cola(e.telefono))))) {
      const suyas = es.filter((e) => cola(e.telefono) === tel), primera = Date.parse(suyas[0].llegada), fs = fichas.get(tel) ?? [];
      const nuevo = !fs.some((f) => Date.parse(f.created_at) < primera);
      r.escribieron++; if (nuevo) r.nuevos++;
      if (suyas.some((e) => e.tema === "curso")) r.curso++;
      if (suyas.some((e) => e.vio_horas)) r.vieronHoras++;
      let reservo = false;
      for (const c of fs.flatMap((f) => citasDe.get(f.id) ?? [])) {
        const t = Date.parse(c.created_at), ultima = (porTel.get(tel) ?? []).filter((e) => Date.parse(e.llegada) <= t).pop();
        if (!ultima || claveDe(ultima) !== clave || t - Date.parse(ultima.llegada) > VENTANA) continue;
        if (c.status === "cancelled") { r.anuladas++; continue; }
        reservo = true; r.reservas++;
        if (c.source === "whatsapp_agente") r.porWhatsapp++;
        if (c.status === "completed") r.atendidas++; else if (c.status !== "no_show") r.pendientes++;
        r.plata += cobrado.get(c.id) ?? 0;
        for (const n of c.servicios) { const s = r.servicios.find((x) => x.nombre === n); if (s) s.reservados++; else r.servicios.push({ nombre: n, reservados: 1 }); }
      }
      if (reservo) { r.reservaron++; if (nuevo) r.reservaronNuevos++; }
    }
    r.servicios.sort((a, b) => b.reservados - a.reservados || a.nombre.localeCompare(b.nombre));
    salida.push(r);
  });
  return salida.sort((a, b) => b.plata - a.plata || b.reservaron - a.reservaron || b.escribieron - a.escribieron);
}
