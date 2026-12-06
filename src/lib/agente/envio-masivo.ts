// Envío masivo por WhatsApp con una plantilla aprobada por Meta. SOLO a quienes aceptaron promociones, sin baja,
// sin bajas del agente (agent_contact_optouts) y sin haber recibido otro masivo en los últimos días.
import { fetchAllRows } from "../accounting";
import { enviarPlantilla, hashContactoWhatsApp, type DependenciasWhatsAppMeta } from "./whatsapp-meta";

export const MAX_POR_ENVIO = 150;
export const DIAS_ENTRE_ENVIOS = 3;
export const PAUSA_MS = 120;

export interface Destinatario { id: string; telefono: string }
export interface Seleccion { destinatarios: Destinatario[]; elegibles: number; excluidos: { sinPermiso: number; baja: number; recientes: number } }

/** Quiénes recibirían el envío. Puro lectura. */
export async function elegirDestinatarios(db: any, tenantId: string, sal: string, tema: string | null, ahora = Date.now()): Promise<Seleccion> {
  const leads = await fetchAllRows<any>(() => db.from("agent_leads").select("id,telefono,tema,acepta_promociones,no_contactar,ultimo_envio").eq("tenant_id", tenantId));
  const bajas = new Set<string>();
  try { for (const b of await fetchAllRows<any>(() => db.from("agent_contact_optouts").select("contact_hash").eq("tenant_id", tenantId))) bajas.add(String(b.contact_hash)); } catch { /* sin tabla: no hay bajas guardadas */ }
  const ex = { sinPermiso: 0, baja: 0, recientes: 0 };
  const destinatarios: Destinatario[] = [];
  const desde = ahora - DIAS_ENTRE_ENVIOS * 86400000;
  for (const l of leads) {
    if (tema && l.tema !== tema) continue;
    if (!l.acepta_promociones) { ex.sinPermiso++; continue; }
    const tel = String(l.telefono ?? "").replace(/\D/g, "");
    if (l.no_contactar || tel.length < 8 || bajas.has(hashContactoWhatsApp(sal, tenantId, tel))) { ex.baja++; continue; }
    if (l.ultimo_envio && new Date(l.ultimo_envio).getTime() > desde) { ex.recientes++; continue; }
    destinatarios.push({ id: String(l.id), telefono: tel });
  }
  return { destinatarios, elegibles: destinatarios.length, excluidos: ex };
}

export async function enviarMasivo(db: any, a: { tenantId: string; plantilla: string; idioma: string; tema: string | null; destinatarios: Destinatario[]; meta: DependenciasWhatsAppMeta; pausaMs?: number }): Promise<{ enviados: number; fallidos: number; pendientes: number }> {
  const lote = a.destinatarios.slice(0, MAX_POR_ENVIO);
  let enviados = 0, fallidos = 0;
  for (const d of lote) {
    const r = await enviarPlantilla({ para: d.telefono, plantilla: a.plantilla, idioma: a.idioma, variables: [] }, a.meta);
    if (r.estado === "aceptado") { enviados++; try { await db.from("agent_leads").update({ ultimo_envio: new Date().toISOString() }).eq("id", d.id); } catch { /* extra */ } }
    else fallidos++; // "incierto" tampoco se reintenta a ciegas
    if (r.estado === "fallido" && fallidos >= 5 && enviados === 0) break; // plantilla no aprobada o llave mala: no seguir insistiendo
    await new Promise((ok) => setTimeout(ok, a.pausaMs ?? PAUSA_MS));
  }
  try { await db.from("agent_envios_masivos").insert({ tenant_id: a.tenantId, plantilla: a.plantilla, tema: a.tema, elegibles: a.destinatarios.length, enviados, fallidos }); } catch { /* sin la migración 208 */ }
  return { enviados, fallidos, pendientes: Math.max(0, a.destinatarios.length - enviados - fallidos) };
}
