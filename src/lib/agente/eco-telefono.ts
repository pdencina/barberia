// Coexistencia: mensajes que el negocio envía desde la app WhatsApp Business del teléfono
// (webhook "smb_message_echoes"). Se anotan en la conversación y el agente se queda callado en ese chat.
import { MARCA_MANUAL } from "./chats-acceso";

export const MARCA_TELEFONO = MARCA_MANUAL + "📱 ";
export const HORAS_SILENCIO_TELEFONO = 4;
export interface EcoTelefono { phoneNumberId: string; para: string; texto: string }

const obj = (v: unknown): any => (v && typeof v === "object" ? v : {});
const lista = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const digitos = (v: unknown): v is string => typeof v === "string" && /^\d{5,20}$/.test(v);

export function extraerEcosTelefono(payload: unknown): EcoTelefono[] {
  if (obj(payload).object !== "whatsapp_business_account") return [];
  const ecos: EcoTelefono[] = [];
  for (const entrada of lista(obj(payload).entry)) for (const cambio of lista(obj(entrada).changes)) {
    if (obj(cambio).field !== "smb_message_echoes") continue;
    const valor = obj(obj(cambio).value), phoneNumberId = obj(valor.metadata).phone_number_id;
    if (!digitos(phoneNumberId)) continue;
    for (const m of lista(valor.message_echoes)) {
      const { to, type } = obj(m);
      // Editar o borrar un mensaje no cuenta como "estoy contestando".
      if (!digitos(to) || typeof type !== "string" || type === "revoke" || type === "edit") continue;
      const cuerpo = type === "text" ? obj(m.text).body : null;
      const texto = typeof cuerpo === "string" && cuerpo.trim() ? cuerpo.slice(0, 1500)
        : type === "image" ? "[imagen]" : type === "document" ? "[documento]" : type === "audio" ? "[audio]" : "[mensaje]";
      ecos.push({ phoneNumberId, para: to, texto });
    }
  }
  return ecos;
}
