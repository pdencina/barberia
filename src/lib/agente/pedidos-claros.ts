// Pedidos que se entienden solos: se responden sin molestar al equipo (casos reales del 27 y 28 dic 2026).
import { normalizar } from "./faq-fija";
import { textoDeFecha, sumar } from "./disponibilidad";
import { horaAmPm } from "../hora-ampm";
import type { CitaEncontrada } from "./mi-cita";

const limpio = (t: string) => normalizar(t).replace(/[^a-z0-9: ]+/g, " ").replace(/\s+/g, " ").trim();

/** «Confirmo la de mañana a las 8»: qué día y hora dice confirmar. null = no es eso. */
export function diceConfirmarHora(texto: string): { dia: "hoy" | "manana" | null; hora: number | null; minutos: number | null } | null {
  const t = limpio(texto);
  if (/[?¿]/.test(texto) || t.split(" ").length > 10 || !/^(?:(?:hola|si|ok|ya) )*confirm(?:o|ado|ada)\b/.test(t) || /\b(?:no|cancel\w*|cambi\w*|pero)\b/.test(t)) return null;
  const h = /\ba las (\d{1,2})(?::(\d{2}))?\b/.exec(t), dia = /\bmanana\b/.test(t) ? "manana" : /\bhoy\b/.test(t) ? "hoy" : null;
  if (!h && !dia && !/\b(?:hora|cita|reserva)\b/.test(t)) return null;
  return { dia, hora: h ? Number(h[1]) : null, minutos: h?.[2] ? Number(h[2]) : null };
}

/** Respuesta solo si UNA hora agendada calza con lo que dice; con dudas, null (sigue el camino de siempre). */
export function respuestaConfirmaHora(p: NonNullable<ReturnType<typeof diceConfirmarHora>>, r: CitaEncontrada | null, hoy: string): string | null {
  const calzan = (r?.citas ?? []).filter((c) => {
    const [h, m] = c.hora.split(":").map(Number);
    return (!p.dia || c.fecha === (p.dia === "hoy" ? hoy : sumar(hoy, 1))) && (p.hora === null || h % 12 === p.hora % 12) && (p.minutos === null || m === p.minutos);
  });
  if (calzan.length !== 1) return null;
  const c = calzan[0];
  return `¡Perfecto! Te esperamos ${textoDeFecha(c.fecha, hoy)} a las *${horaAmPm(c.hora)}* con *${c.profesional}* 🙌`;
}

export const TEXTO_COTIZACION = "¡Claro! ¿De qué servicio quieres la cotización? Cuéntame cuál te interesa (por ejemplo, rizos permanentes o color).";
/** «Me gustaría hacer una cotización», sin decir de qué. */
export const pideCotizacionSinDetalle = (texto: string) => /^(?:(?:hola|buenas|buenas tardes|buenas noches|buenos dias) )*(?:(?:quiero|quisiera|necesito|me gustaria) )?(?:(?:hacer|pedir|solicitar) )?(?:una )?cotiza(?:cion|r)$/.test(limpio(texto));

/** Precio, fecha u horario del curso: está en el resumen. «Quiero inscribirme» sigue avisando al equipo. */
export function preguntaDatoDelCurso(texto: string): boolean {
  const t = limpio(texto);
  return t.split(" ").length <= 20 && /\b(?:cuanto (?:cuesta|vale|sale)|precio|valor|cuando (?:comienza|empieza|parte|inicia)|fecha de inicio|que horario)\b/.test(t)
    && !/\b(?:quiero (?:inscribirme|reservar)|me inscribo|transfer\w*|deposit\w*|pague)\b/.test(t);
}
