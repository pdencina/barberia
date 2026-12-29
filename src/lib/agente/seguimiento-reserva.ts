// Quien vio horas y no terminó de reservar recibe UN recordatorio, 15 minutos a 3 horas después. Apagado por defecto (migración 226).
// Solo dentro de las 24 h en que WhatsApp deja escribir gratis, de 9:00 a 21:00, y nunca si ya reservó, se despidió, pidió no ser contactado o lo atiende una persona.
import { ahoraChile } from "./disponibilidad";
import { tokenDeNegocio } from "./token-meta";
import { registrarChat } from "./chats";
import { citasPorTelefono } from "./citas-telefono";
import { MARCA_PAUSA, MARCA_REANUDA } from "./pausa";
import { registrarEntradaAnuncio, TIPO_SEGUIMIENTO } from "./embudo-anuncios";
import { enviarBotones } from "./whatsapp-meta";
import { VIGENCIA_MIN } from "./reserva-chat";

const MIN = 60000;
export const TEXTO_SEGUIMIENTO = "¿Te ayudo a terminar tu reserva? 🙂 Toca el botón y te muestro las horas que quedan ahora.";
export const horaDeSeguimiento = (minutos: number) => minutos >= 9 * 60 && minutos < 21 * 60;
export interface MensajeCorto { direccion: string; texto: string; created_at: string }
/** ¿Corresponde escribirle? `ms`: sus últimos mensajes, del más nuevo al más antiguo. */
export function correspondeSeguimiento(estado: { updated_at: string; seguimiento_at: string | null }, ms: MensajeCorto[], ahora: number): boolean {
  const visto = Date.parse(estado.updated_at), pasado = ahora - visto;
  if (pasado < (VIGENCIA_MIN + 15) * MIN || pasado > 210 * MIN) return false;
  if (estado.seguimiento_at && ahora - Date.parse(estado.seguimiento_at) < 7 * 86400000) return false;
  const marca = ms.find((m) => m.texto === MARCA_PAUSA || m.texto === MARCA_REANUDA);
  if (marca?.texto === MARCA_PAUSA) return false;
  const entrante = ms.find((m) => m.direccion === "entrante");
  // Si después de ver las horas escribió otra cosa (se despidió, preguntó algo más), la conversación siguió por otro lado.
  if (!entrante || Date.parse(entrante.created_at) > visto + MIN) return false;
  return !ms.some((m) => m.direccion === "saliente" && /^\[(?:manual|tel[eé]fono)\]/i.test(m.texto) && ahora - Date.parse(m.created_at) < 12 * 3600000);
}

export async function enviarSeguimientos(db: any, ahora = Date.now()): Promise<number> {
  if (!horaDeSeguimiento(ahoraChile(ahora).minutos)) return 0;
  const n = await db.from("agent_whatsapp_settings").select("tenant_id,phone_number_id,phone_number_id_2").eq("enabled", true).eq("seguimiento_reservas", true);
  if (n.error) return 0; // sin la migración 226
  let enviados = 0;
  for (const neg of (n.data ?? []) as any[]) {
    // Con dos números no se sabe por cuál escribió: es preferible no escribirle desde uno que no conoce.
    if (!neg.phone_number_id || neg.phone_number_id_2) continue;
    const e = await db.from("agent_chat_state").select("contact_hash,updated_at,seguimiento_at").eq("tenant_id", neg.tenant_id).in("etapa", ["oferta", "datos"]).lt("updated_at", new Date(ahora - (VIGENCIA_MIN + 15) * MIN).toISOString()).gt("updated_at", new Date(ahora - 210 * MIN).toISOString()).limit(30);
    for (const s of (e.data ?? []) as any[]) {
      try {
        const m = await db.from("agent_chats").select("direccion,texto,created_at,telefono,canal").eq("tenant_id", neg.tenant_id).eq("contact_hash", s.contact_hash).order("created_at", { ascending: false }).limit(40);
        const ms = (m.data ?? []) as any[], para = String(ms.find((x) => x.telefono)?.telefono ?? "").replace(/\D/g, "");
        if (!para || ms[0]?.canal === "instagram" || !correspondeSeguimiento(s, ms, ahora)) continue;
        const [baja, lead, citas] = await Promise.all([
          db.from("agent_contact_optouts").select("id").eq("tenant_id", neg.tenant_id).eq("contact_hash", s.contact_hash).maybeSingle(),
          db.from("agent_leads").select("no_contactar").eq("tenant_id", neg.tenant_id).eq("telefono", para).maybeSingle(),
          citasPorTelefono(db, neg.tenant_id, para),
        ]);
        // Ante la duda (no se pudo consultar) o si ya tiene hora, no se le escribe.
        if (baja.error || baja.data || lead.data?.no_contactar === true || citas === null || citas.length > 0) continue;
        // Se marca antes de enviar: dos ejecuciones a la vez no lo mandan dos veces.
        const marca = db.from("agent_chat_state").update({ seguimiento_at: new Date(ahora).toISOString() }).eq("tenant_id", neg.tenant_id).eq("contact_hash", s.contact_hash).eq("updated_at", s.updated_at);
        const u = await (s.seguimiento_at ? marca.eq("seguimiento_at", s.seguimiento_at) : marca.is("seguimiento_at", null)).select("contact_hash");
        if (u.error || !u.data?.length) continue;
        const r = await enviarBotones({ para, cuerpo: TEXTO_SEGUIMIENTO, botones: [{ id: "m1", title: "Ver horas" }] }, { token: await tokenDeNegocio(db, neg.tenant_id), version: process.env.WHATSAPP_API_VERSION ?? "", phone_number_id: String(neg.phone_number_id), fetch: (url: any, o: any) => fetch(url, { ...o, signal: AbortSignal.timeout(5000) }) });
        if (r.estado !== "aceptado") continue;
        enviados++;
        await registrarChat(db, { tenantId: neg.tenant_id, contactHash: s.contact_hash, telefono: para, direccion: "saliente", tipo: "texto", texto: TEXTO_SEGUIMIENTO });
        // Queda anotado para medir cuántos terminaron reservando y pagando.
        await registrarEntradaAnuncio(db, { tenantId: neg.tenant_id, telefono: para, texto: "", anuncio: { anuncioId: "", tipo: TIPO_SEGUIMIENTO, titular: "Recordatorio a quien vio horas" }, ahora });
      } catch { /* uno que falla no detiene al resto */ }
    }
  }
  return enviados;
}
