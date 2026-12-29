// Respuestas del curso de barbería que no necesitan IA: salen al instante y también cuando la IA no está disponible.
// Datos publicados en estudiolevels.cl/cursos y confirmados por Nico el 29 dic 2026 (edad 12, herramientas propias, "quedan pocos" sin número).
// Al abrir otra fecha se cambian aquí, en textoResumenCurso() (menu.ts) y en el contexto del agente.
import { normalizar } from "./faq-fija";
import { corregirClaves } from "./curso";

export const PAGINA_CURSO = "https://www.estudiolevels.cl/cursos";
export const MALLA_CURSO = "https://www.estudiolevels.cl/malla-curso-barberia.pdf";
export type CanalCurso = "whatsapp" | "instagram";
type Clave = "valor" | "pago" | "fechas" | "cupos" | "inscribir" | "donde" | "edad" | "experiencia" | "herramientas" | "malla" | "certificado" | "devolucion" | "falta" | "alumnos" | "modelos" | "incluye" | "video";

const limpio = (t: string) => corregirClaves(normalizar(t).replace(/ñ/g, "n").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim());

// El orden es el de la respuesta cuando preguntan varias cosas.
const TEMAS: { clave: Clave; pide: RegExp; texto: string | ((c: CanalCurso) => string) }[] = [
  { clave: "valor", pide: /\b(?:precios?|valor(?:es)?|costos?|cuanto (?:cuesta|vale|sale|es|cobran|seria|hay que pagar|es el abono)|cnto (?:cuesta|vale|sale)|k?uanto (?:cuesta|vale|sale)|abono|saldo)\b/, texto: "💰 El curso cuesta *$390.000*.\nReservas tu cupo con un abono de *$100.000*, que se descuenta del total. El saldo de *$290.000* se paga a más tardar el primer día presencial." },
  { clave: "pago", pide: /\b(?:(?:formas?|medios?|metodos?|modos?) de pago|como (?:se )?pag(?:a|o|ar)|cuotas?|tarjetas?|credito|debito|efectivo|transferencias?|mercado ?pago)\b/, texto: "💳 Puedes pagar con *débito, crédito, transferencia o efectivo*. Con crédito, *hasta en 12 cuotas* por la página." },
  { clave: "fechas", pide: /\b(?:fechas?|horarios?|cuando (?:es|son|parte|comienza|empieza|inicia|arranca)|(?:que|k|q) dias?|a (?:que|k|q) hora|que hora|cuantas clases|online|presencial(?:es)?|cuanto dura|duracion|inicio)\b/, texto: "📅 Parte el *lunes 4 de enero de 2027* con una clase online de 20:15 a 22:30.\nDespués son 10 clases presenciales, *martes y miércoles de 19:00 a 22:30*." },
  { clave: "malla", pide: /\b(?:malla|temario|contenidos?|programa|que (?:se )?(?:aprend\w+|ensenan|ven)|folleto|brochure)\b/, texto: (c) => c === "instagram" ? `📄 Aquí está la malla del curso:\n${MALLA_CURSO}` : "📄 Aquí tienes la malla del curso de barbería." },
  { clave: "cupos", pide: /\b(?:cupos?|vacantes?|plazas?)\b(?! con)/, texto: `Sí, todavía hay cupos, pero *quedan pocos*: son máximo 8 alumnos.\nAseguras el tuyo con el abono de *$100.000* aquí:\n${PAGINA_CURSO}` },
  { clave: "inscribir", pide: /\b(?:inscri\w+|matricul\w*|reserv\w+ (?:mi |un |el )?cupo|(?:donde|como|a donde) (?:abono|transfiero|pago|deposito|hago el abono)|datos (?:de|para) (?:la )?transfer\w*|me interesa (?:tomar|hacer)(?:lo)?)\b/, texto: `✍️ Para inscribirte:\n1. Entra a ${PAGINA_CURSO}\n2. Llena tus datos y paga el abono de *$100.000* (o el total).\n3. Tu cupo queda reservado cuando se aprueba el pago.\n\nSi prefieres transferir, en la misma página está *Transfiere el abono*; después mándanos el comprobante por aquí.` },
  { clave: "donde", pide: /\b(?:donde (?:es|son|queda|quedan|estan|se hace|se realiza|se hacen)|direccion|ubicacion|ubicad\w+|metro|como llego)\b|^(?:y )?donde$/, texto: "📍 Las clases son en *Juan de Dios Malebrán 1889, Puente Alto*. Metro Las Mercedes o Protectora de la Infancia." },
  { clave: "edad", pide: /\b(?:edad|menor(?:es)?(?: de edad)?|mayor de edad|mi hij[oa]|desde (?:que|los) (?:edad|anos))\b/, texto: "👦 Es desde los *12 años*. Los menores necesitan el apoyo y acompañamiento de sus padres." },
  { clave: "experiencia", pide: /\b(?:experiencia|conocimientos?|desde cero|principiantes?|nunca he (?:cortado|hecho)|no se (?:nada|cortar))\b/, texto: "No necesitas experiencia: es un curso *desde cero*. Partes con cabezal técnico y después trabajas con modelos reales." },
  { clave: "herramientas", pide: /\b(?:herramientas?|materiales|maquinas?|tijeras?|kit|implementos?)\b/, texto: "✂️ Las herramientas *no están incluidas*: cada alumno lleva las suyas. Te asesoramos para elegirlas y puedes pedirnos una cotización con descuento." },
  { clave: "certificado", pide: /\b(?:certifica\w*|diploma)\b/, texto: "🎓 Sí, al finalizar recibes un certificado de participación." },
  { clave: "devolucion", pide: /\b(?:reembols\w*|devuelv\w+|devolucion|devolver)\b/, texto: "El abono de *$100.000* no es reembolsable, porque asegura tu cupo." },
  { clave: "falta", pide: /\b(?:si (?:falto|no puedo ir|pierdo)|falt(?:o|ar) a|recuper\w+)\b/, texto: "Las clases van una tras otra y no se recuperan. Si sabes que vas a faltar a alguna, avísanos con tiempo." },
  { clave: "alumnos", pide: /\bcuant[oa]s (?:alumnos|personas|estudiantes)\b/, texto: "Son *máximo 8 alumnos* por curso." },
  { clave: "modelos", pide: /\bmodelos?\b/, texto: "Sí, practicas con modelos reales y cada alumno lleva los suyos." },
  { clave: "incluye", pide: /\b(?:que incluye|incluid[oa]s?|que trae)\b/, texto: "Incluye material de estudio digital, cabezal técnico para practicar, coffee break, acompañamiento y certificado." },
  { clave: "video", pide: /\bvideos?\b/, texto: "🎥 Video del curso:\nhttps://youtu.be/Cv4-g-LBzXo" },
];
// Preguntas parecidas que esas respuestas NO resuelven: las ve la IA o una persona.
const NO_ES_ESO = /\b(?:gana|ganan|ganar|sueldo|descuentos?|rebaja|promo\w*|mas barat\w*|mas economic\w*|muy car\w*|factura|boleta|grabad\w+|otra fecha|proxim\w+|cambiar de fecha|cambiar la fecha|segundo nivel|avanzad\w+|feriados?|termina|reconocid\w+|estado|ya (?:pague|transferi|abone|me inscribi|estoy inscrit\w)|comprobante|extranjer\w+|antecedentes|con videos|una mujer|soy mujer|(?:sirve|sirven) para (?:trabajar|independ\w+)|esa fecha|online si|(?:conocer|visitar|ver) el (?:lugar|local|estudio)|(?:dos|2|tres|3) personas|mi hijo y yo)\b|(?<!que )(?<!que se )\bensenan\b|\bno me (?:deja|funciona|llego|ha llegado)\b/;

const RELLENO = new Set("hola holi ola buenas buenos buena buen dias dia tardes noches nico nicolas amigo amigos bro hermano oye disculpa consulta quiero quisiera kiero necesito me gustaria saber conocer ver tener dame deme mandame manda enviame envia enviar puedes podrias pueden podrian porfa porfavor por favor gracias muchas mas info informacion toda todo sobre del de el la los las lo un una y e o a al en con para por q que k es son se su sus mi curso cursos barberia inicial clase clases reservo reservar cuesta cuanto tambien ademas interesa preguntar x pregunta si tienen hay queda quedan cuantos cuanta aun todavia disponible disponibles".split(" "));

/** Temas del curso que reconoce en el mensaje. [] = ninguno, o trae algo que estas respuestas no resuelven. */
export function temasDelCurso(texto: string): Clave[] {
  const t = limpio(texto);
  if (!t || t.split(" ").length > 40 || NO_ES_ESO.test(t)) return [];
  const claves = TEMAS.filter((x) => x.pide.test(t)).map((x) => x.clave);
  const quitar = new Set<Clave>();
  // "cuánto sale el kit" es de herramientas; "cómo reservo mi cupo" es inscribirse; "¿devuelven el abono?" no pregunta el valor.
  if (claves.includes("herramientas") && !/\bcurso\b/.test(t)) quitar.add("valor").add("incluye");
  if (claves.includes("inscribir")) quitar.add("cupos").add(/transfer|deposit|donde|\bcomo\b.*\bpag/.test(t) && !/tarjeta|cuota/.test(t) ? "pago" : "inscribir");
  if (quitar.has("inscribir")) quitar.delete("inscribir");
  if (claves.includes("devolucion")) quitar.add("valor");
  if (claves.includes("experiencia")) quitar.add("malla");
  if (/\bincluy\w+\b/.test(t) && claves.includes("herramientas")) quitar.add("incluye");
  return claves.filter((c) => !quitar.has(c));
}

const textoDe = (claves: Clave[], canal: CanalCurso) => TEMAS.filter((x) => claves.includes(x.clave)).map((x) => (typeof x.texto === "string" ? x.texto : x.texto(canal))).join("\n\n");

/** Respuesta con los datos fijos. null = no lo sabe, o preguntó tantas cosas que conviene el resumen (más de 4). */
export function respuestaDelCurso(texto: string, canal: CanalCurso): string | null {
  const c = temasDelCurso(texto);
  return c.length > 0 && c.length <= 4 ? textoDe(c, canal) : null;
}

/** ¿Se puede contestar sin IA? Solo si el mensaje es únicamente palabras clave ("malla valor formas de pago"), o pregunta cupos o cómo inscribirse. */
export function directaDelCurso(texto: string, canal: CanalCurso): string | null {
  const c = temasDelCurso(texto);
  if (!c.length || c.length > 4) return null;
  let resto = ` ${limpio(texto)} `;
  for (const x of TEMAS) if (x.pide.test(resto.trim()) || c.includes(x.clave)) resto = resto.replace(new RegExp(x.pide.source.replace(/^\\b|\\b$/g, ""), "g"), " ");
  const sobran = resto.split(" ").filter((w) => w && !RELLENO.has(w));
  return sobran.length === 0 && (c.length >= 2 || c.includes("cupos") || c.includes("inscribir") || c.includes("malla")) ? textoDe(c, canal) : null;
}

/** Pide todo de una vez: "necesito toda la info", o más de 4 temas juntos. */
export const pideTodoElCurso = (texto: string) => temasDelCurso(texto).length > 4 || /^(?:info|informacion|mas info|mas informacion|detalles)$/.test(limpio(texto).split(" ").filter((w) => !["hola", "buenas", "nico", "quiero", "necesito", "porfa", "por", "favor", "me", "gustaria", "tener", "dame", "toda", "la"].includes(w)).join(" "));

export const TEXTO_PAGO_TARJETA = `💳 Paga aquí con débito o crédito (*hasta 12 cuotas*):\n${PAGINA_CURSO}\n\nLlenas tus datos, pagas el abono (o el total) y tu cupo queda reservado cuando se aprueba el pago.`;
export const TEXTO_CURSO_QUE_SABER = "¿Qué te gustaría saber del curso? Puedo contarte el *valor*, las *fechas*, la *malla* o cómo *inscribirte*.";
