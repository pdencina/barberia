// Agente en Instagram (mensajes directos). Lógica pura: extraer mensajes y enviar texto. Sin entorno global ni red propia.
import { createHmac } from "node:crypto";
import { responderFaq, datoSeguro, type DatosFaq } from "./faq-fija";
import { esSoloSaludo, esVolver, opcionMenu, textoMenu, textoCurso, infoGeneral, RESPUESTA_OTRAS } from "./menu";
import { opcionPropia, menuDelNegocio, pideInfoGeneral } from "./menu-propio";
import { conLlamadaAReservar } from "./cta";
import { textoManicure } from "./manicure";
import { senalCurso } from "./curso";

export interface MensajeInstagram { mid: string; cuentaId: string; remitenteId: string; texto: string }

const obj = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Saca los mensajes de texto de clientes. Ignora ecos (lo que envía la propia cuenta), adjuntos sin texto y reacciones. */
export function extraerMensajesInstagram(payload: unknown): MensajeInstagram[] {
  const salida: MensajeInstagram[] = [];
  if (!obj(payload) || payload.object !== "instagram" || !Array.isArray(payload.entry)) return salida;
  const agregar = (m: unknown) => {
    const msg = obj(m) ? m.message : null;
    if (!obj(m) || !obj(msg) || msg.is_echo === true || typeof msg.mid !== "string" || typeof msg.text !== "string" || !msg.text.trim()) return;
    const remitente = obj(m.sender) ? m.sender.id : null, cuenta = obj(m.recipient) ? m.recipient.id : null;
    if (typeof remitente !== "string" || typeof cuenta !== "string" || !/^\d{5,30}$/.test(remitente) || !/^\d{5,30}$/.test(cuenta) || remitente === cuenta) return;
    salida.push({ mid: msg.mid.slice(0, 300), cuentaId: cuenta, remitenteId: remitente, texto: msg.text.slice(0, 1000) });
  };
  for (const e of payload.entry.slice(0, 20)) {
    if (!obj(e)) continue;
    // Formato clásico: entry[].messaging[]
    if (Array.isArray(e.messaging)) for (const m of e.messaging.slice(0, 50)) agregar(m);
    // Formato nuevo: entry[].changes[] con field "messages" y value igual a un evento
    if (Array.isArray(e.changes)) for (const c of e.changes.slice(0, 50)) if (obj(c) && c.field === "messages") agregar(c.value);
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
    const res = await deps.fetch(`https://graph.facebook.com/${deps.version}/${args.cuentaId}/messages`, {
      method: "POST", redirect: "error", headers: { Authorization: `Bearer ${deps.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: { id: args.para }, message: { text: args.texto.slice(0, 1000) } }),
    });
    if (res.status < 200 || res.status >= 300) { let motivo = ""; try { const j: any = await (res as any).json(); motivo = String(j?.error?.message ?? "").slice(0, 200); } catch { /* sin cuerpo */ } console.error(`[instagram] envío rechazado ${res.status} ${motivo}`); return false; }
    return true;
  } catch { return false; }
}

export const esSaludoInstagram = (texto: string) => esSoloSaludo(texto) || esVolver(texto);

/** Pregunta directa por el curso, sin haber pasado por el menú ("¿quedan cupos para el curso?"). */
export const preguntaDeCurso = (texto: string) => senalCurso(texto) === "curso";

export interface RespuestaMenu { texto?: string; derivar?: boolean; consulta?: string }
/** Mismo menú y mismas opciones (1 a 5) que WhatsApp, siempre como texto (Instagram no tiene botones ni listas). null = no es del menú. */
export function respuestaMenuInstagram(texto: string, datos: DatosFaq | null): RespuestaMenu | null {
  if (esSaludoInstagram(texto)) return { texto: textoMenu(datos, "saludo") };
  const op = opcionMenu(texto);
  if (op === null) return null;
  const suMenu = menuDelNegocio(datos), propia = opcionPropia(op, suMenu);
  const otras: RespuestaMenu = { texto: RESPUESTA_OTRAS, derivar: true };
  if (propia?.tipo === "otras") return otras;
  const info = infoGeneral(datos), general: RespuestaMenu = info ? { texto: conLlamadaAReservar(info, datos?.negocio.linkReserva) } : otras;
  if (propia?.tipo === "boton" && pideInfoGeneral(propia.boton)) return general;
  if (propia?.tipo === "boton") return propia.boton.respuesta ? { texto: propia.boton.respuesta } : { consulta: propia.boton.titulo };
  if (propia?.tipo === "reservar") return { consulta: "quiero reservar" };
  if (suMenu.length) return { texto: textoMenu(datos, "no_entendi") }; // un número que su menú no tiene
  if (op === 1) return { consulta: "quiero reservar" };
  if (op === 2) return { texto: textoCurso() };
  if (op === 3) return general;
  if (op === 4) return otras;
  return { texto: textoManicure() };
}

/** Nombre de usuario de Instagram de quien escribe (una consulta; null si Meta no lo entrega). */
export async function usuarioInstagram(idContacto: string, deps: { token: string; version: string; fetch: typeof fetch }): Promise<string | null> {
  try {
    if (!/^\d{5,30}$/.test(idContacto) || !deps.token.trim() || !/^v\d+\.\d+$/.test(deps.version)) return null;
    const res = await deps.fetch(`https://graph.facebook.com/${deps.version}/${idContacto}?fields=username,name`, { headers: { Authorization: `Bearer ${deps.token}` }, redirect: "error" });
    if (res.status < 200 || res.status >= 300) return null;
    const j: any = await res.json();
    const u = typeof j?.username === "string" && /^[A-Za-z0-9._]{1,40}$/.test(j.username) ? `@${j.username}` : (typeof j?.name === "string" ? j.name.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60) : "");
    return u || null;
  } catch { return null; }
}

/** Textos con los que el agente avisa que una persona atenderá. Tras enviarlos, el agente debe callar. */
export function esAvisoDeDerivacion(texto: string): boolean {
  const t = String(texto ?? "");
  return t === TEXTO_SIN_RESPUESTA_INSTAGRAM || t === RESPUESTA_OTRAS;
}

/** ¿Lo último que dijo el agente fue avisar que una persona atenderá? Entonces no repite el aviso: solo responde si tiene una respuesta real. */
export function yaDerivado(ultimoSalienteTexto: string | null | undefined): boolean {
  return !!ultimoSalienteTexto && esAvisoDeDerivacion(ultimoSalienteTexto);
}
