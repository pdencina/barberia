// "Modo curso": si el cliente está hablando del curso de barbería, la conversación se queda en el curso
// hasta que pida claramente algo de la barbería (una hora, un corte, un servicio) o escriba "menú".
import { normalizar } from "./faq-fija";
import { esVolver, opcionMenu } from "./menu";

const limpio0 = (t: string) => normalizar(t).replace(/[!¡¿?.,;:*]+/g, " ").replace(/\s+/g, " ").trim();

/** Distancia entre dos palabras (una letra de más, de menos, distinta o dos juntas cambiadas cuenta 1). */
function distancia(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
// Palabras clave que se reconocen aunque vengan con faltas ("cruso", "curo", "inscrbiirme"). Cada una con su palabra correcta.
const CLAVES: { canon: string; max: (len: number) => number }[] = [
  { canon: "curso", max: () => 1 }, { canon: "cursos", max: () => 1 },
  { canon: "inscribirme", max: () => 2 }, { canon: "inscribirse", max: () => 2 }, { canon: "inscribir", max: () => 2 }, { canon: "inscribo", max: () => 2 }, { canon: "inscripcion", max: () => 2 },
  { canon: "matricula", max: () => 1 }, { canon: "certificado", max: () => 2 }, { canon: "alumnos", max: () => 1 },
];
const NO_CORREGIR = new Set(["curar", "cura", "curas", "cursi", "cursor", "curva", "curvo"]);
/** Texto con las palabras clave mal escritas llevadas a su forma correcta. */
export function corregirClaves(t: string): string {
  return t.split(" ").map((w) => {
    if (w.length < 4 || NO_CORREGIR.has(w)) return w;
    for (const c of CLAVES) if (w === c.canon) return w;
    for (const c of CLAVES) if (Math.abs(w.length - c.canon.length) <= 2 && distancia(w, c.canon) <= c.max(w.length)) return c.canon;
    return w;
  }).join(" ");
}
const limpio = (t: string) => corregirClaves(limpio0(t));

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
  return /\b(?:quiero|kiero|quero|queria|quisiera|deseo|como (?:me|lo|la|puedo|hago para)|me (?:quiero|gustaria))\b.{0,25}\b(?:inscri\w+|matricul\w+|tomar el curso|hacer el curso|entrar al curso|reservar (?:mi |un |el )?cupo|abonar|pagar)\b|\b(?:donde|como) (?:abono|transfiero|pago|deposito)\b|\bme inscribo\b/.test(n);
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

IMPORTANTE: esta conversación es sobre el CURSO DE BARBERÍA. Interpreta cada mensaje como una pregunta sobre el curso (precio, fechas, días, horario, edad, pago, cupos), aunque no lo nombre. Nunca ofrezcas cortes ni horas de atención. Analiza bien qué pregunta antes de responder. El cliente escribe por WhatsApp: puede tener faltas de ortografía, abreviaciones ("q", "xq", "cnto", "kiero"), no usar tildes ni signos, o juntar varias dudas; interpreta lo que quiso decir y, si trae varias preguntas, responde cada una en una frase corta.
RESPONDE LO JUSTO Y NECESARIO: solo lo que preguntó, en 1 o 2 frases cortas. No repitas precio, abono, fechas ni ningún dato que no haya pedido. Si la pregunta es de sí o no, empieza con "Sí" o "No" y agrega solo el dato clave (por ejemplo: "Sí, el abono se descuenta. El saldo es de $290.000."). Si preguntan por cupos, di que quedan pocos (máximo 8 alumnos), nunca un número. Si quieren inscribirse o pagar, dales el enlace https://www.estudiolevels.cl/cursos, donde lo hacen en línea. Si dudan por el precio, cuéntales con calma qué reciben y cómo se puede pagar, sin presionar. Si piden "toda la información" o varios datos a la vez, arma una respuesta ordenada: un título en MAYÚSCULAS y *negritas*, viñetas "•" con cada dato, y el precio y la fecha de inicio destacados en *negritas*. En ese caso incluye siempre el enlace https://www.estudiolevels.cl/cursos y cierra diciendo que le dejas también la malla del curso en PDF (el sistema la envía justo después).`;
/** Manda un número cuando el curso no va por números ("4", otra vez "4"): se le muestra cómo seguir, sin repetir lo mismo. */
export const TEXTO_CURSO_NUMERO = "Perfecto. Escribe tu consulta sobre el curso con palabras, o responde *malla*, *valor*, *fechas* o *video*. Para volver al inicio escribe *menú*.";
export const esNumeroEnCurso = (texto: string) => /^\s*(?:[4-9]|[1-9]\d)\s*[.)]?\s*$/.test(texto);
export const TEXTO_CURSO_SI = "¡Dale! ¿Te cuento el valor, las fechas o la malla del curso?";
export const TEXTO_CURSO_PENDIENTE = "Ese detalle del curso te lo confirma el equipo por este mismo chat.";
