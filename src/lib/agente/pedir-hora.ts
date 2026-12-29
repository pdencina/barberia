// "Quiero reservar una hora": en vez de mandar solo el enlace, el agente pregunta con quién y ayuda a reservar por el chat.
import type { DatosFaq } from "./faq-fija";
import { normalizar } from "./faq-fija";

const limpio = (t: string) => normalizar(t).replace(/[!¡¿?.,;:]+/g, " ").replace(/\s+/g, " ").trim();
const SALUDO = /^(?:(?:holaa+|hola|holi|buenos dias|buenas tardes|buenas noches|buen dia|buenas|saludos|que tal|como estas?) )+/;
const GENERAL = /^(?:(?:quiero|quisiera|necesito|deseo|me gustaria|queria|puedo|podria|como puedo|como) )?(?:(?:agendar|reservar|agendarme|agendo|reservo|pedir|sacar|tomar)(?: (?:una|un|mi))?(?: (?:hora|cita|turno|reserva))?|(?:una|un) (?:hora|cita|turno|reserva))(?: (?:por favor|porfa|porfavor|plis))?$/;
const CUALQUIERA = /^(?:(?:con )?(?:el |la )?(?:primer[oa]?|quien) (?:que )?(?:este |esta |tenga )?(?:disponible|libre|hora)|(?:con )?(?:el |la )?primer[oa]|(?:con )?cualquiera|(?:me )?da (?:lo mismo|igual)|sin preferencia|no tengo preferencia|(?:con )?el que sea)(?: (?:profesional|barbero|por favor|porfa))?$/;

const CORTE = /^(?:(?:quiero|quisiera|necesito|me gustaria|queria) )?(?:(?:cortarme|cortar)(?: (?:el )?(?:pelo|cabello))?|me quiero cortar(?: (?:el )?(?:pelo|cabello))?|(?:hacerme )?un corte(?: de (?:pelo|cabello))?)(?: (?:por favor|porfa))?$/;

/** "¿Cómo puedo reservar una hora y puedo llegar por orden de llegada?": pide hora y además pregunta si puede ir sin reserva. */
export const preguntaOrdenDeLlegada = (texto: string) => /\borden de llegada\b|\bsin (?:reserva|hora|cita)\b/.test(limpio(texto));
export const pideHoraYLlegada = (texto: string) => preguntaOrdenDeLlegada(texto) && /\b(?:reservar|agendar|pedir hora|tomar hora)\b/.test(limpio(texto));
const PRECIO_SOLO = /^(?:y )?(?:(?:que|cual es el|cual es su) (?:valor|precio)(?: (?:tiene|tienen|es|del corte))?|(?:valor|precio)|cuanto (?:vale|cuesta|sale|cobran|es|seria)(?: (?:un )?corte)?)(?: (?:por favor|porfa|porfavor))?$/;
/** "Hola, qué valor tiene": pregunta el precio sin decir de qué; se responde con el corte, que es lo que casi todos piden. */
export const precioSinServicio = (texto: string) => PRECIO_SOLO.test(limpio(texto).replace(SALUDO, ""));
export const PREGUNTA_PRECIO = /\b(?:valor|valores|precio|precios|vale|valen|cuesta|cuestan|sale|salen|cobran|cobra)\b/;

export function esPedidoGeneral(texto: string): boolean {
  const t = limpio(texto).replace(SALUDO, "");
  return GENERAL.test(t) || CORTE.test(t);
}

export function preguntaPreferencia(datos: DatosFaq | null): string | null {
  const nombres = (datos?.profesionales ?? []).map((p) => p.nombre?.trim()).filter(Boolean) as string[];
  if (nombres.length < 2) return null;
  const link = datos?.negocio.linkReserva?.trim();
  return `¡Claro, te ayudo a reservar! ¿Tienes preferencia de profesional?\n\n${nombres.slice(0, 12).map((n) => `• ${n}`).join("\n")}\n\nEscríbeme el nombre, o *primero disponible* y te muestro las horas más próximas.${link ? `\n\nSi prefieres hacerlo tú: ${link}` : ""}`;
}

/** La respuesta a esa pregunta (un nombre solo, o "primero disponible") convertida en una consulta de horas. null = no es eso. */
export function consultaDePreferencia(texto: string, datos: DatosFaq | null): string | null {
  const t = limpio(texto).replace(SALUDO, "");
  if (CUALQUIERA.test(t)) return "tienen horas disponibles";
  const nombre = t.replace(/^(?:con|prefiero(?: con| a)?) /, "").replace(/ (?:por favor|porfa)$/, "");
  const hallados = (datos?.profesionales ?? []).filter((p) => { const n = limpio(p.nombre ?? ""); return !!n && (n === nombre || n.split(" ")[0] === nombre); });
  return hallados.length === 1 ? `${hallados[0].nombre} tiene hora disponible` : null;
}
