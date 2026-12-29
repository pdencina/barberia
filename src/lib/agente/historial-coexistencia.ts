// Coexistencia: al conectar un número que sigue en la app WhatsApp Business, Meta permite pedir UNA vez (dentro de 24 h)
// los contactos y el historial (webhook "history"). Solo se guardan los chats recientes, el mismo plazo que cualquier conversación.
// Los contactos se piden porque Meta exige el paso, pero no se guardan.
import { DIAS_CONSERVAR_CHATS } from "./chats";

export interface MensajeHistorial { contacto: string; delNegocio: boolean; texto: string; fecha: string }
export interface LoteHistorial { phoneNumberId: string; mensajes: MensajeHistorial[] }

const obj = (v: unknown): any => (v && typeof v === "object" ? v : {});
const lista = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const digitos = (v: unknown): v is string => typeof v === "string" && /^\d{5,20}$/.test(v);

export function extraerHistorial(payload: unknown, ahora = Date.now()): LoteHistorial[] {
  if (obj(payload).object !== "whatsapp_business_account") return [];
  const desde = ahora - DIAS_CONSERVAR_CHATS * 86400000;
  const lotes: LoteHistorial[] = [];
  for (const entrada of lista(obj(payload).entry)) for (const cambio of lista(obj(entrada).changes)) {
    if (obj(cambio).field !== "history") continue;
    const valor = obj(obj(cambio).value), phoneNumberId = obj(valor.metadata).phone_number_id;
    if (!digitos(phoneNumberId)) continue;
    const mensajes: MensajeHistorial[] = [];
    for (const bloque of lista(valor.history)) for (const hilo of lista(obj(bloque).threads)) {
      const contacto = obj(hilo).id;
      if (!digitos(contacto)) continue;
      for (const m of lista(obj(hilo).messages)) {
        const { from, type, timestamp } = obj(m);
        const ms = Number(timestamp) * 1000;
        if (!digitos(from) || typeof type !== "string" || type === "revoke" || type === "edit" || !(ms >= desde && ms <= ahora)) continue;
        const cuerpo = type === "text" ? obj(m.text).body : null;
        const texto = typeof cuerpo === "string" && cuerpo.trim() ? cuerpo.slice(0, 1500)
          : type === "image" ? "[imagen]" : type === "document" ? "[documento]" : type === "audio" ? "[audio]" : "[mensaje]";
        mensajes.push({ contacto, delNegocio: from !== contacto, texto, fecha: new Date(ms).toISOString() });
      }
    }
    if (mensajes.length) lotes.push({ phoneNumberId, mensajes });
  }
  return lotes;
}

type Fetch = (url: string, init?: any) => Promise<{ ok: boolean }>;
/** Pide a Meta los contactos y luego el historial. Cada paso se puede hacer una sola vez por conexión. */
export async function pedirSincronizacion(token: string, phoneId: string, d: { fetch: Fetch; version: string }): Promise<boolean> {
  let bien = true;
  for (const sync_type of ["smb_app_state_sync", "history"]) {
    try {
      const r = await d.fetch(`https://graph.facebook.com/${d.version}/${phoneId}/smb_app_data`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", sync_type }), redirect: "error",
      });
      if (!r.ok) bien = false;
    } catch { bien = false; }
  }
  return bien;
}
