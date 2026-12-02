// Cuando el agente no puede resolver algo y lo pasa al equipo, la respuesta depende de lo que pidió el cliente:
// así no recibe siempre "déjame confirmarlo" y el equipo recibe los datos que necesita (nombre, fecha, hora, profesional).
import { normalizar } from "./faq-fija";

export type IntencionDerivada = "cancelar" | "cambiar" | "hora" | "avisar_antes" | null;

const CANCELAR = /\bcancel\w*\b|\bno (?:podre|podria|voy a poder|puedo) (?:asistir|ir|llegar)\b|\bno (?:asistire|ire)\b/;
const CAMBIAR = /\b(?:cambiar|cambio|mover|moverla|reagendar|reprogramar|postergar|adelantar|adelantarla|atrasar|atrasarla)\b.{0,30}\b(?:hora|cita|reserva|para|dia|temprano|tarde)\b|\b(?:mas temprano|mas tarde|otro dia|otra hora|otro horario)\b/;
const HORA = /\b(?:a las|para las|la de las|las)\s+(?:\d{1,2}(?::?\d{2})?|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/;
const AVISAR_ANTES = /\b(?:si se (?:desocupa|libera)|se desocupa|se libera|avisen|avisame|avisenme)\b/;
const MANIPULACION = /\b(?:tu|su|el) (?:prompt|codigo fuente|instrucciones|configuracion)\b|\bmuestrame (?:tu |el )?(?:codigo|prompt)\b|\b(?:cual es|dime|dame) (?:tu|el) (?:prompt|codigo)\b|\bignora\b.{0,30}\b(?:instrucciones|reglas|todo|lo anterior)\b|\bsystem prompt\b|\bactua como\b|\bjailbreak\b|\bmodo (?:dan|desarrollador)\b/;

const limpio = (t: string) => normalizar(t).replace(/[!¡¿?.,;:*]+/g, " ").replace(/\s+/g, " ").trim();

/** Intentos de que el agente muestre sus instrucciones o cambie de papel: no es una consulta para el equipo. */
export const esManipulacion = (texto: string) => typeof texto === "string" && MANIPULACION.test(limpio(texto));

export function intencionDeDerivacion(texto: string): IntencionDerivada {
  if (typeof texto !== "string" || texto.length > 300) return null;
  const t = limpio(texto);
  if (CANCELAR.test(t)) return "cancelar";
  if (CAMBIAR.test(t)) return "cambiar";
  if (AVISAR_ANTES.test(t)) return "avisar_antes";
  if (t.length <= 45 && HORA.test(t) && !/\b(?:cuesta|precio|valor|cuanto)\b/.test(t)) return "hora";
  return null;
}

export const TEXTO_DERIVADO: Record<Exclude<IntencionDerivada, null>, string> = {
  cancelar: "Entendido 🙌 Ya le avisé al equipo para ver tu hora. Para ubicarla rápido, escríbeme tu *nombre completo* y la *fecha y hora* que tenías, y te confirman por aquí.",
  cambiar: "Entendido 🙌 Ya le avisé al equipo. Para mover tu hora, dime *qué día y a qué hora* te acomoda y con *qué profesional*, y te confirman por aquí.",
  hora: "Anotado 🙌 Se lo paso al equipo para confirmarte esa hora. Si puedes, escríbeme tu *nombre* y con *qué profesional*, así lo resuelven más rápido.",
  avisar_antes: "Anotado 🙌 Le paso tu mensaje al equipo para que vea si se puede ajustar tu hora y te confirman por aquí.",
};
export const TEXTOS_DERIVADOS: string[] = Object.values(TEXTO_DERIVADO);
