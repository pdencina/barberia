// Envío masivo por WhatsApp con una plantilla aprobada por Meta. SOLO a quienes aceptaron promociones, sin baja,
// sin bajas del agente (agent_contact_optouts) y sin haber recibido otro masivo en los últimos días.
import { fetchAllRows } from "../accounting";
import { enviarPlantilla, hashContactoWhatsApp, normalizarTelefonoWhatsApp, type DependenciasWhatsAppMeta } from "./whatsapp-meta";

export const MAX_POR_ENVIO = 150;
export const DIAS_ENTRE_ENVIOS = 3;
export const PAUSA_MS = 120;
/** La ruta de Vercel corta a los 60 s: se para antes y el resto queda para el siguiente envío. */
export const MAX_MS_ENVIO = 45000;
export type Publico = "clientes" | "interesados";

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

/** Clientes de la ficha con permiso de promociones. Exige la tabla 222: sin ella no se puede evitar repetir. */
export async function elegirClientes(db: any, tenantId: string, sal: string, ahora = Date.now()): Promise<Seleccion> {
  const clientes = await fetchAllRows<any>(() => db.from("clients").select("id,phone,marketing_consent,do_not_contact").eq("tenant_id", tenantId).order("id"));
  const enviados = await fetchAllRows<any>(() => db.from("agent_masivo_enviados").select("contact_hash,enviado_at").eq("tenant_id", tenantId).order("contact_hash"));
  const desde = ahora - DIAS_ENTRE_ENVIOS * 86400000;
  const recientes = new Set<string>(enviados.filter((e) => new Date(e.enviado_at).getTime() > desde).map((e) => String(e.contact_hash)));
  const bajas = new Set<string>();
  const hash = (tel: string) => hashContactoWhatsApp(sal, tenantId, tel);
  try { for (const b of await fetchAllRows<any>(() => db.from("agent_contact_optouts").select("contact_hash").eq("tenant_id", tenantId))) bajas.add(String(b.contact_hash)); } catch { /* sin tabla: no hay bajas guardadas */ }
  // Lo que se marcó en Interesados (no contactar, envío reciente) también vale para el mismo número.
  try {
    for (const l of await fetchAllRows<any>(() => db.from("agent_leads").select("telefono,no_contactar,ultimo_envio").eq("tenant_id", tenantId))) {
      const tel = normalizarTelefonoWhatsApp(l.telefono);
      if (!tel) continue;
      if (l.no_contactar) bajas.add(hash(tel));
      if (l.ultimo_envio && new Date(l.ultimo_envio).getTime() > desde) recientes.add(hash(tel));
    }
  } catch { /* sin interesados */ }
  // Un número con la baja en cualquiera de sus fichas queda fuera, y solo recibe una vez.
  for (const c of clientes) { const tel = normalizarTelefonoWhatsApp(c.phone); if (tel && c.do_not_contact) bajas.add(hash(tel)); }
  const ex = { sinPermiso: 0, baja: 0, recientes: 0 };
  const vistos = new Set<string>();
  const destinatarios: Destinatario[] = [];
  for (const c of clientes) {
    if (!c.marketing_consent) { ex.sinPermiso++; continue; }
    const tel = normalizarTelefonoWhatsApp(c.phone);
    if (!tel || tel.length < 10) continue;
    const h = hash(tel);
    if (vistos.has(h)) continue;
    vistos.add(h);
    if (bajas.has(h)) { ex.baja++; continue; }
    if (recientes.has(h)) { ex.recientes++; continue; }
    destinatarios.push({ id: String(c.id), telefono: tel });
  }
  return { destinatarios, elegibles: destinatarios.length, excluidos: ex };
}

export async function enviarMasivo(db: any, a: { tenantId: string; plantilla: string; idioma: string; tema: string | null; destinatarios: Destinatario[]; meta: DependenciasWhatsAppMeta; pausaMs?: number; publico?: Publico; sal?: string; maxMs?: number }): Promise<{ enviados: number; fallidos: number; pendientes: number }> {
  const lote = a.destinatarios.slice(0, MAX_POR_ENVIO);
  let enviados = 0, fallidos = 0;
  const inicio = Date.now();
  for (const d of lote) {
    if (Date.now() - inicio > (a.maxMs ?? MAX_MS_ENVIO)) break;
    const r = await enviarPlantilla({ para: d.telefono, plantilla: a.plantilla, idioma: a.idioma, variables: [] }, a.meta);
    if (r.estado === "aceptado") enviados++;
    else fallidos++; // "incierto" tampoco se reintenta a ciegas
    if (a.publico === "clientes" && r.estado !== "fallido") {
      const g = await db.from("agent_masivo_enviados").upsert({ tenant_id: a.tenantId, contact_hash: hashContactoWhatsApp(a.sal ?? "", a.tenantId, d.telefono), enviado_at: new Date().toISOString() }, { onConflict: "tenant_id,contact_hash" });
      if (g?.error) break; // sin registro se podría repetir: mejor parar
    } else if (a.publico !== "clientes" && r.estado === "aceptado") {
      try { await db.from("agent_leads").update({ ultimo_envio: new Date().toISOString() }).eq("id", d.id); } catch { /* extra */ }
    }
    if (r.estado === "fallido" && fallidos >= 5 && enviados === 0) break; // plantilla no aprobada o llave mala: no seguir insistiendo
    await new Promise((ok) => setTimeout(ok, a.pausaMs ?? PAUSA_MS));
  }
  try { await db.from("agent_envios_masivos").insert({ tenant_id: a.tenantId, plantilla: a.plantilla, tema: a.tema, elegibles: a.destinatarios.length, enviados, fallidos }); } catch { /* sin la migración 208 */ }
  return { enviados, fallidos, pendientes: Math.max(0, a.destinatarios.length - enviados - fallidos) };
}
