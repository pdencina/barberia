// Agente en Instagram (mensajes directos). Lógica pura: extraer mensajes y enviar texto. Sin entorno global ni red propia.
import { createHmac } from "node:crypto";
import { responderFaq, type DatosFaq } from "./faq-fija";

export interface MensajeInstagram { mid: string; cuentaId: string; remitenteId: string; texto: string }

const obj = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Saca los mensajes de texto de clientes. Ignora ecos (lo que envía la propia cuenta), adjuntos sin texto y reacciones. */
export function extraerMensajesInstagram(payload: unknown): MensajeInstagram[] {
  const salida: MensajeInstagram[] = [];
  if (!obj(payload) || payload.object !== "instagram" || !Array.isArray(payload.entry)) return salida;
  for (const e of payload.entry.slice(0, 20)) {
    if (!obj(e) || !Array.isArray(e.messaging)) continue;
    for (const m of e.messaging.slice(0, 50)) {
      const msg = obj(m) ? m.message : null;
      if (!obj(msg) || msg.is_echo === true || typeof msg.mid !== "string" || typeof msg.text !== "string" || !msg.text.trim()) continue;
      const remitente = obj(m.sender) ? m.sender.id : null, cuenta = obj(m.recipient) ? m.recipient.id : null;
      if (typeof remitente !== "string" || typeof cuenta !== "string" || !/^\d{5,30}$/.test(remitente) || !/^\d{5,30}$/.test(cuenta) || remitente === cuenta) continue;
      salida.push({ mid: msg.mid.slice(0, 300), cuentaId: cuenta, remitenteId: remitente, texto: msg.text.slice(0, 1000) });
    }
  }
  return salida;
}

/** Huella del contacto de Instagram (no se guarda el identificador en claro). */
export const hashContactoInstagram = (sal: string, tenantId: string, remitenteId: string) =>
  createHmac("sha256", sal).update(JSON.stringify(["agente:instagram:v1", tenantId, remitenteId])).digest("hex");

export const TEXTO_SIN_RESPUESTA_INSTAGRAM = "¡Gracias por escribirnos! 🙌 Una persona del equipo te responderá por aquí en cuanto pueda.";

/** Respuesta del agente: solo reglas fijas y respuestas que escribió el administrador. Si no sabe, devuelve null (lo ve una persona). */
export function responderInstagram(texto: string, datos: DatosFaq | null): string | null {
  const r = responderFaq(texto, datos);
  return r.tipo === "respuesta" ? r.texto : null;
}

export async function enviarTextoInstagram(args: { cuentaId: string; para: string; texto: string }, deps: { token: string; version: string; fetch: typeof fetch }): Promise<boolean> {
  try {
    if (!deps.token.trim() || !/^v\d+\.\d+$/.test(deps.version) || !/^\d{5,30}$/.test(args.cuentaId) || !/^\d{5,30}$/.test(args.para) || !args.texto.trim()) return false;
    const res = await deps.fetch(`https://graph.instagram.com/${deps.version}/${args.cuentaId}/messages`, {
      method: "POST", redirect: "error", headers: { Authorization: `Bearer ${deps.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: { id: args.para }, message: { text: args.texto.slice(0, 1000) } }),
    });
    return res.status >= 200 && res.status < 300;
  } catch { return false; }
}
