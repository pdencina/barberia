// Los momentos en que se gana o se pierde un cupo del curso: «ya, quiero», «está caro», «lo voy a pensar», «ya transferí», «con tarjeta».
// Respuestas fijas con los datos publicados del curso: sin IA, sin descuentos, plazos ni cupos inventados, y sin insistir.
import { normalizar } from "./faq-fija";

const limpio = (t: string) => normalizar(t).replace(/ñ/g, "n").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
export type MomentoCurso = "quiere" | "tarjeta" | "pago" | "caro" | "pensar";
const INICIO = "^(?:(?:hola|ya|ok|oka|okey|si|sii+|dale|listo|perfecto|bueno|buena|genial|super|gracias|uf+|uy|pucha|mm+|bro|amigo|nico|entonces|igual) )*";
const FIN = "(?: (?:entonces|porfa|porfavor|por favor|gracias|bro|amigo|nico|altiro|al tiro|de una))*$";
const es = (cuerpo: string) => new RegExp(`${INICIO}(?:${cuerpo})${FIN}`);

const QUIERE = es("(?:lo |la )?(?:quiero|kiero)(?: (?:tomar(?:lo)?|hacer(?:lo)?|entrar|participar|un cupo|mi cupo|el cupo|ese cupo|el curso|tomar el curso|hacer el curso|entrar al curso))?|me anoto|anotame|me apunto|apuntame|me sumo|me tinca|me interesa(?: mucho)?|lo tomo|voy|cuenta conmigo|como (?:lo )?(?:hago|hacemos|sigo|seguimos)(?: para (?:tomarlo|entrar|participar))?|que (?:tengo|hay) que hacer|reserva(?:me|r)?(?: (?:un|mi|el))? cupo|guardame(?: un| el| mi)? cupo");
const TARJETA = es("(?:con|por|prefiero(?: con)?|pago con|quiero pagar con|en) ?(?:la )?(?:tarjeta|debito|credito|webpay|mercado ?pago)(?: de (?:credito|debito))?|tarjeta");
/** Dice que YA pagó (no que quiere hacerlo): el comprobante lo revisa una persona. */
const PAGO = /\b(?:ya |acabo de |recien )?(?:hice|realice|mande|envie) (?:la |el |una |un )?(?:transferencia|deposito|abono|pago)\b|\b(?:ya|recien) (?:transferi|deposite|abone|pague|esta pagado|quedo pagado)\b|^(?:hola )?(?:transferi|deposite|abone|pague)\b/;
const NO_ES_PAGO = /\b(?:no|error|equivo\w*|devol\w*|devuel\w*|reembols\w*|dos veces|2 veces|todavia|aun|cuando|si)\b/;
const CARO = /\b(?:(?:esta|es|sale|lo encuentro|se me hace|me parece|muy|bien|re|super|algo|un poco|tan|que) (?:muy |bien |re |super |algo |un poco |medio |tan )*(?:car[oa]|elevad[oa])|car[oa]|no (?:me alcanza|tengo (?:la plata|el dinero|plata|tanta plata|esa plata|tanto))|mucha plata|fuera de (?:mi )?presupuesto)\b/;
const PENSAR = es("(?:(?:lo |la )?(?:voy a|tengo que|dejame|quiero|debo) (?:pensarlo|pensar|verlo|ver|conversarlo|consultarlo|hablarlo|evaluarlo|revisarlo)(?: (?:bien|primero|con (?:mi|la|el) \\w+|en (?:la )?casa))?|lo (?:pienso|converso|veo|hablo|consulto|reviso|evaluo)(?: (?:bien|con (?:mi|la|el) \\w+))?|lo (?:voy a|tengo que) (?:pensar|ver|conversar|consultar|hablar|evaluar|revisar)(?: (?:bien|con (?:mi|la|el) \\w+))?|(?:despues|luego|mas tarde|manana) (?:te|les?) (?:aviso|confirmo|hablo|escribo|digo)|(?:te|les?) (?:aviso|confirmo)(?: (?:despues|luego|mas tarde|manana))?)(?: y (?:te|les?) (?:aviso|confirmo|hablo|escribo|digo))?");

/** `ultimo`: lo último que dijo el agente; «con tarjeta» solo es elegir si se le acaba de preguntar cómo paga. null = no es ninguno de estos momentos. */
export function momentoDelCurso(texto: unknown, ultimo: string | null = null): MomentoCurso | null {
  if (typeof texto !== "string" || texto.length > 160) return null;
  const t = limpio(texto), largo = t.split(" ").length, pregunta = /[?¿]/.test(texto);
  if (!t) return null;
  if (!pregunta && largo <= 14 && PAGO.test(t) && !NO_ES_PAGO.test(t)) return "pago";
  if (largo <= 14 && CARO.test(t) && !/\b(?:descuentos?|rebaja|promo\w*|corte|por que|xq|herramientas|maquinas?)\b/.test(t)) return "caro";
  if (!pregunta && PENSAR.test(t)) return "pensar";
  if (ultimo && /¿Cómo prefieres pagarlo\?/.test(ultimo) && TARJETA.test(t)) return "tarjeta";
  // «¿Cómo lo hago?» viene como pregunta y también es un sí.
  return QUIERE.test(t) && !(pregunta && !/\bcomo\b|\bque\b/.test(t)) ? "quiere" : null;
}

export const TEXTO_CURSO_CARO = "Te entiendo 🙌 No tienes que pagarlo todo de una vez: partes con un abono de *$100.000* y el saldo de *$290.000* va a más tardar el primer día presencial. Con tarjeta de crédito, *hasta en 12 cuotas*.\n\nIncluye 11 clases, material digital, cabezal técnico, práctica con modelos reales y certificado.";
export const TEXTO_CURSO_PENSAR = "¡Claro, tómate tu tiempo! 🙌 Son máximo 8 alumnos y *quedan pocos cupos*. Cuando te decidas, reservas el tuyo aquí mismo con el abono de *$100.000*.";
export const TEXTO_CURSO_PAGO = "¡Buenísimo, gracias! 🙌 Envía el comprobante por este chat con tu *nombre completo* y el equipo te confirma tu cupo.";
export const TEXTO_CURSO_QUIERE_IG = (pagina: string) => `¡Buenísimo! 🙌 Tu cupo queda reservado con el abono de *$100.000*, que se descuenta del total.\n\n💳 Con tarjeta, aquí:\n${pagina}\n\n🏦 Si prefieres transferir, escríbeme *transferencia* y te doy los datos.`;
