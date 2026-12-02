// "Modo curso": si el cliente está hablando del curso de barbería, la conversación se queda en el curso
// hasta que pida claramente algo de la barbería (una hora, un corte, un servicio) o escriba "menú".
import { normalizar } from "./faq-fija";
import { esVolver, opcionMenu } from "./menu";

const limpio = (t: string) => normalizar(t).replace(/[!¡¿?.,;:*]+/g, " ").replace(/\s+/g, " ").trim();

const HABLA_DEL_CURSO = /\b(cursos?|cursillo|malla|temario|academia|clases?|matricul\w*|inscri\w+|alumn\w+|certificad\w+|diploma|aprend\w+|ense[nñ]an|ense[nñ]ar|estudiar)\b/;
/** "info", "quiero más información": hoy lo que se está consultando es el curso. */
const PIDE_INFO_SUELTA = /^(?:(?:hola|holi|buenas|buenos dias|buenas tardes|buenas noches) )?(?:(?:quiero|quisiera|necesito|me interesa|me gustaria tener|dame|deme) )?(?:mas )?(?:info|informacion)(?: (?:porfa|porfavor|por favor))?$/;

const PIDE_BARBERIA: RegExp[] = [
  /\b(?:mi|mis) (?:hora|horas|cita|citas|reserva|reservas)\b/,
  /\b(?:agendar|agendarme|agendo|reservar|reservo|pedir|tomar|sacar|quiero|queria|quisiera|necesito)\b.{0,20}\b(?:hora|horas|cita|turno)\b/,
  /\b(?:hora|horas|cita|turno) (?:para |con |disponible)/,
  /\b(?:tienen|tiene|hay|queda|quedan) (?:alguna )?horas?\b/,
  /\b(?:cortarme|cortarse|cortarle|me quiero cortar|un corte|corte de (?:pelo|cabello))\b/,
  /\b(?:visos|mechas|rizos?|ondulacion\w*|color global|tintura|manicure)\b/,
  /\b(?:llego tarde|voy atrasad\w|estoy atrasad\w)\b/,
];

export type SenalCurso = "curso" | "barberia" | null;

/** null = el mensaje no cambia de tema ("hola", "¿cuánto vale?", "¿qué días son?"). */
export function senalCurso(texto: string): SenalCurso {
  const n = limpio(texto).replace(/\ben curso\b/g, " ");
  if (!n) return null;
  const op = opcionMenu(texto);
  if (op === 2) return "curso";
  if (op === 4) return null;
  if (op !== null || esVolver(texto)) return "barberia";
  if (HABLA_DEL_CURSO.test(n) || PIDE_INFO_SUELTA.test(n)) return "curso";
  return PIDE_BARBERIA.some((r) => r.test(n)) ? "barberia" : null;
}

/** `mensajes`: lo que escribió el cliente, del más antiguo al más nuevo (incluido el actual). Manda la última señal clara. */
export function enConversacionDeCurso(mensajes: string[]): boolean {
  for (let i = mensajes.length - 1; i >= 0; i--) { const s = senalCurso(mensajes[i]); if (s) return s === "curso"; }
  return false;
}

/** Quiere inscribirse o pagar: además de responder, se avisa al dueño para cerrar la venta. */
export function quiereInscribirse(texto: string): boolean {
  const n = limpio(texto);
  return /\b(?:quiero|queria|quisiera|deseo|como (?:me|lo|la|puedo|hago para)|me (?:quiero|gustaria))\b.{0,25}\b(?:inscri\w+|matricul\w+|tomar el curso|hacer el curso|entrar al curso|reservar (?:mi |un |el )?cupo|abonar|pagar)\b|\b(?:donde|como) (?:abono|transfiero|pago|deposito)\b|\bme inscribo\b/.test(n);
}

/** Datos generales que también necesita quien pregunta por el curso (cómo llegar, estacionamiento, Instagram). Se mira solo la pregunta del bloque. */
const GENERAL_UTIL = /estacionamiento|metro|micro|transporte p[uú]blico|instagram|d[oó]nde (?:est[aá]n|queda)|direcci[oó]n|ubicaci[oó]n/i;
/** Nunca pasan al modo curso: datos bancarios y trabajos químicos. */
const NO_PASAR = /\bRUT\b|Cuenta Vista|Cuenta Corriente|trabajo qu[ií]mico/i;
/** Solo las partes del contexto que hablan del curso (y cómo llegar, estacionamiento o Instagram): así un "¿cuánto vale?" nunca se responde con el precio de un corte. */
export function contextoDelCurso(contexto: string): string {
  return contexto.replace(/\r\n/g, "\n").split(/\n{2,}/).filter((b) => !NO_PASAR.test(b) && (/\b(curso|cursos|clases?|alumnos?)\b/i.test(b) || GENERAL_UTIL.test(b.split("\n")[0] ?? ""))).join("\n\n");
}

export const REGLA_CURSO = `

IMPORTANTE: esta conversación es sobre el CURSO DE BARBERÍA. Interpreta cada mensaje como una pregunta sobre el curso (precio, fechas, días, horario, edad, pago, cupos), aunque no lo nombre. Nunca ofrezcas cortes ni horas de atención. Analiza bien qué pregunta antes de responder.
RESPONDE LO JUSTO Y NECESARIO: solo lo que preguntó, en 1 o 2 frases cortas. No repitas precio, abono, fechas ni ningún dato que no haya pedido. Si la pregunta es de sí o no, empieza con "Sí" o "No" y agrega solo el dato clave (por ejemplo: "Sí, el abono se descuenta. El saldo es de $290.000.").`;
export const TEXTO_CURSO_SI = "¡Dale! ¿Te cuento el valor, las fechas o la malla del curso?";
export const TEXTO_CURSO_PENDIENTE = "Ese detalle del curso te lo confirma el equipo por este mismo chat.";
