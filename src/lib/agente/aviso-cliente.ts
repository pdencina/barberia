// El cliente CUENTA algo ("ya reagendé para más tarde", "ya cancelé", "voy en camino"): se le agradece y se le confirma,
// en vez de leerlo como una consulta de horas. Sin IA. Si trae una pregunta, sigue el camino de siempre.
import { normalizar } from "./faq-fija";
import { textoDeFecha } from "./disponibilidad";
import { horaAmPm } from "../hora-ampm";
import type { BuscarCitas } from "./mi-cita";

export type TipoAviso = "agendo" | "cancelo" | "camino" | "puerta" | "problema" | "noasisto" | "mantengo";
const MANTENGO = /^(?:no )?(?:no (?:quiero|voy a|necesito|deseo) (?:cancelar|anular)|(?:cancelar|anular) no (?:quiero|voy))(?: (?:mi|la) (?:hora|cita|reserva))?(?: gracias)?$/;
// Está en el local y no le abren: es urgente, aunque venga como pregunta.
const PUERTA = /\b(no sale nadie|nadie sale|no me (?:abren|abre nadie)|nadie (?:me )?(?:abre|atiende la puerta|contesta (?:la puerta|el timbre))|no abren la puerta)\b/;
const PREGUNTA = /\b(saber|quisiera|queria|quiero|puedo|pueden|podria|necesito|como|cuando|donde|cual|que hora|correo|mail|codigo|confirmacion|no me|no se|no pude|no puedo|tienen|tiene|hay)\b/;
// Sin «ya» ni tilde, «reagende mi hora» o «cancele mi cita» son un pedido, no un aviso.
// Algo pasa con una hora ya tomada: lo ve una persona (no es una búsqueda de horas).
const PROBLEMA = /\b(?:tengo|tuve|hay) un (?:problema|inconveniente|error)\b.*\b(?:hora|cita|reserva)\b/;
const NOASISTO = /\bno (?:podre|voy a poder|puedo|voy a) (?:asistir|ir\b)|\bno (?:podre|voy a poder) llegar\b|\bno (?:alcanzo|alcanzamos|voy a alcanzar|vamos a alcanzar) a llegar\b|\b(?:ir|asistir) no (?:voy a poder|podre|puedo)\b|\ba llegar no (?:alcanzo|alcanzamos)\b|\b(?:deseo|quiero|necesito) (?:cancelar|anular)\b/;
const AGENDO = /\bya (?:re ?agende|agende|reserve|cambie (?:mi |la )?(?:hora|cita)|tome (?:otra|una) hora|pedi (?:otra|una) hora)\b/;
const CANCELO = /\bya (?:cancele|anule)\b/;
const AGENDO_TILDE = /(?:^|\s)(?:re ?agendé|cambié (?:mi |la )(?:hora|cita))(?=\s|$|[.,!])/i;
const CANCELO_TILDE = /(?:^|\s)(?:cancelé|anulé) (?:mi|la) (?:hora|cita|reserva)/i;
const PEDIDO = /\b(por favor|porfa|porfavor|plis)\b/;
const PAGO = /\b(abono|pago|pague|transfer\w*|luca\w*|plata|deposit\w*|monto|valor)\b/; // «cancelé» también es «pagué»
// Otras formas reales de avisar que ya están ahí: "estoy afuerita", "ya estoy acá", "en la puerta", "hola buen día llegamos".
const EN_LA_PUERTA = "(?:estoy|estamos|ando) (?:(?:aqui|aca|ya) )*(?:afuer\\w*|en la puerta)|(?:afuer\\w*(?: de la \\w+)?|en la puerta) (?:ya )?(?:estoy|estamos)|(?:ya )?(?:estoy|estamos) (?:aca|aqui)$|^(?:aqui|aca) (?:estoy|estamos)(?: ya)?$|llegue ya|^(?:(?:buen dia|buenos dias|buenas tardes) )?llegamos$";
const CAMINO_EXTRA = new RegExp(`\\b(?:voy de camino|(?:en|de) camino voy|llegando estoy|en (?:unos )?\\d{1,2} (?:minutos?|min) (?:llego|llegamos))\\b|${EN_LA_PUERTA}`);
const YA_EXTRA = new RegExp(EN_LA_PUERTA);
const CAMINO = /\b(?:voy (?:en camino|saliendo|llegando|para alla)|estoy (?:afuera|llegando|en camino|abajo)|ya llegue|ya llegamos|ya estamos (?:aqui|aca|afuera|abajo|en el local)|llegamos al (?:lugar|local)|ando afuera)\b/;
const YA_LLEGO = /\b(?:ya llegue|ya llegamos|llegamos al (?:lugar|local)|ya estamos (?:aqui|aca|afuera|abajo|en el local)|(?:estoy|estamos|ando) (?:aqui )?(?:afuera|abajo))\b/;
/** Ya está en el local (a veces se atiende a puertas cerradas): siempre se le avisa al dueño. */
export const estaAfuera = (texto: string) => { const t = tipoDeAviso(texto); return t === "puerta" || (t === "camino" && llego(texto)); };
function llego(texto: string): boolean { const t = sinSignos(texto).replace(/^(?:(?:hola+|holi+s?) )+/, ""); return YA_LLEGO.test(t) || YA_EXTRA.test(t); }
// «llego en 8 minutos», «voy a llegar en un rato»: aviso de llegada con plazo. Con una hora exacta («llego a las 7») puede ser un cambio: va a una persona.
const LLEGO_EN = /\b(?:(?:ya )?(?:llego|llegare|llegamos|llegaremos|voy a llegar|estare llegando|casi llego)|llegando) (?:en|dentro de) (?:(?:unos|uno|un|\d{1,2}) ?)?(?:minutos?|mins?|rato|poquito|breve|nada)\b/;

const EMOJIS = new RegExp("[\\p{Extended_Pictographic}\\ufe0f]","gu");
const sinSignos = (s: string) => normalizar(s).replace(EMOJIS, " ").replace(/[!¡¿?.,;:]+/g, " ").replace(/\s+/g, " ").trim();

export function tipoDeAviso(texto: string): TipoAviso | null {
  if (typeof texto !== "string" || texto.length > 160) return null;
  const t = sinSignos(texto).replace(/^(?:(?:hola+|holi+s?|buenas|buenos dias|buenas tardes|buenas noches|hey|ola) )+/, "");
  if (PUERTA.test(t)) return "puerta";
  if (MANTENGO.test(t)) return "mantengo";
  if (/[?¿]/.test(texto)) return null;
  if (PROBLEMA.test(t)) return "problema";
  if (NOASISTO.test(t) && !PAGO.test(t)) return "noasisto";
  if (PREGUNTA.test(t) || PEDIDO.test(t)) return null;
  if (AGENDO.test(t) || AGENDO_TILDE.test(texto)) return "agendo";
  if (CANCELO.test(t) || CANCELO_TILDE.test(texto)) return PAGO.test(t) ? null : "cancelo";
  return CAMINO.test(t) || CAMINO_EXTRA.test(t) || LLEGO_EN.test(t) ? "camino" : null;
}

export async function responderAviso(texto: string, hoy: string, telefono: string, buscar?: BuscarCitas): Promise<string | null> {
  const tipo = tipoDeAviso(texto);
  if (!tipo) return null;
  if (tipo === "puerta") return "¡Disculpa la espera! 🙏 Ya le avisé al equipo, vamos de inmediato.";
  if (tipo === "camino" && llego(texto)) return "¡Gracias por avisar! 🙌 Ya le avisé al equipo, vamos de inmediato.";
  if (tipo === "mantengo") return "Perfecto, tu hora queda igual 🙌 ¡Te esperamos!";
  if (tipo === "camino") return "¡Gracias por avisar! 🙌 Te esperamos.";
  let citas: { profesional: string; fecha: string; hora: string }[] | null = null;
  if (buscar) { try { citas = (await buscar({ telefono }))?.citas ?? []; } catch { citas = null; } }
  const lista = (citas ?? []).slice(0, 3).map((c) => `• *${c.profesional}*, ${textoDeFecha(c.fecha, hoy)} a las *${horaAmPm(c.hora)}*`).join("\n");
  if (tipo === "problema" || tipo === "noasisto") {
    const inicio = tipo === "problema" ? "Entiendo 🙌 Le aviso al equipo ahora para que revise tu hora y te responda por aquí." : "Gracias por avisarnos 🙌 Le aviso al equipo ahora para que te responda por aquí.";
    return lista ? `${inicio}\n\nEsto es lo que tengo registrado:\n${lista}` : inicio;
  }
  if (tipo === "agendo") {
    if (lista) return `¡Perfecto, gracias por avisar! 🙌 Así quedó tu agenda:\n\n${lista}\n\n¡Te esperamos!`;
    return citas ? "¡Perfecto, gracias por avisar! 🙌 No veo la hora con este número; si quieres que la revise, envíame tu *código de reserva*." : "¡Perfecto, gracias por avisar! 🙌 ¡Te esperamos!";
  }
  return lista ? `Gracias por avisarnos 🙌 Todavía veo agendado:\n\n${lista}\n\nSi es la que querías cancelar, dímelo y lo revisa el equipo.` : "Gracias por avisarnos 🙌 Cuando quieras volver, escríbeme y te ayudo a reservar.";
}
