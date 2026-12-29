// Consulta de disponibilidad por WhatsApp: "¿Matías tiene hora a las 3?", "¿qué horas tienen mañana?".
// Determinista y de SOLO LECTURA: no guarda nada ni pide datos personales. Las horas libres las calcula la misma función que
// usa la reserva web (inyectada), para no tener dos reglas distintas. Nunca repite el texto del cliente en la respuesta.
import { normalizar, mensajeAdmitido, datoSeguro, type DatosFaq } from "./faq-fija";
import { palabraCalza } from "./nombres";

export interface HorasLibres { slots: string[]; cerrado: boolean; fueraDeVentana: boolean }
export interface DependenciasDisponibilidad {
  ahora: () => number;
  horasLibres: (profesionalId: string, fecha: string, duracionMin: number) => Promise<HorasLibres>;
  /** Fecha de la oferta anterior: si el cliente no escribe fecha, se usa esta en vez de "hoy" y la respuesta sale más corta. */
  fechaPorDefecto?: string;
  /** Profesional de la oferta anterior (si fue uno solo): un seguimiento sin nombre ("en la tarde") se entiende con él. */
  profesionalPorDefecto?: string;
  /** Horas que ya se le dieron: "más tarde" / "más temprano" se miden contra ellas. */
  horasOfrecidas?: string[];
  /** Servicio pedido ("rizos"): solo ofrece a quienes lo hacen y calcula los huecos con SU duración (3 horas), no con el tiempo base. */
  servicio?: { id: string; nombre: string; duracionMin: number };
}
// Lo que se le ofreció al cliente, para que su siguiente mensaje ("quiero la de las 15:15") se entienda sin que nadie intervenga.
// No guarda texto del cliente: solo profesional, fecha y horas libres ofrecidas.
export interface OpcionOfrecida { id: string; nombre: string; duracionMin: number; fecha: string; horas: string[] }
export interface Oferta { /** Se muestran todas las sugeridas (pidió ver todas las horas de alguien). */ completa?: boolean; horaExacta: string | null; opciones: OpcionOfrecida[]; /** Servicio que pidió el cliente (se conserva hasta el cierre: no se le vuelve a preguntar). */ servicioId?: string; /** Horas concretas que se le mostraron para elegir tocando (fila 1, 2, 3...). */ sugeridas?: Sugerida[]; /** true = van numeradas en el texto: un "2" escrito también elige. */ numeradas?: boolean }
export interface Sugerida { id: string; nombre: string; duracionMin: number; fecha: string; hora: string; /** Citas de esa persona (para elegir cuáles quedan a la vista). */ carga?: number }
export type ResultadoDisponibilidad = { tipo: "respuesta"; texto: string; oferta?: Oferta } | { tipo: "sin_consulta" };

export const MAX_HORAS_OFRECIDAS = 40;
export const MAX_SUGERIDAS = 3; // WhatsApp muestra hasta 3 botones a la vista: se elige de un toque, sin abrir una lista
const enMinutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
/** `n` horas repartidas a lo largo del día (la primera, la última y otras entremedio), en orden. */
export const repartidas = (hs: string[], n: number): string[] => (hs.length <= n ? hs : n <= 1 ? hs.slice(0, 1) : Array.from({ length: n }, (_, i) => hs[Math.round((i * (hs.length - 1)) / (n - 1))]));
/** Horas concretas para elegir de un toque: con hora pedida, las más cercanas; sin ella, repartidas en el día. Cada una con alguien distinto, empezando por quienes tienen MENOS citas
 *  (pedido de Nico, 29 dic 2026: el agente ayuda a llenar la agenda de quien va más vacío). Las dos primeras son las que se ven como botones. */
export function sugerir(xs: Array<{ p: { id: string; nombre: string; duracionMin: number; carga?: number }; horas: string[] }>, fecha: string, hora: number | null, max = MAX_SUGERIDAS): Sugerida[] {
  const horas = Array.from(new Set(xs.flatMap((x) => x.horas))).sort();
  if (horas.length === 0) return [];
  const cerca = hora === null ? [] : horas.slice().sort((a, b) => Math.abs(enMinutos(a) - hora) - Math.abs(enMinutos(b) - hora) || a.localeCompare(b));
  const exacta = hora !== null && enMinutos(cerca[0]) === hora;
  const metas = hora === null ? repartidas(horas, max) : exacta ? Array<string>(Math.min(max, xs.filter((x) => x.horas.includes(cerca[0])).length)).fill(cerca[0]) : cerca.slice(0, max);
  const usos = new Map<string, number>(), salida: Sugerida[] = [], uso = (x: (typeof xs)[number]) => usos.get(x.p.id) ?? 0;
  for (const meta of metas) {
    const libres = xs.map((x) => ({ x, horas: x.horas.filter((h) => (hora === null || h === meta) && !salida.some((s) => s.hora === h && s.id === x.p.id)) })).filter((c) => c.horas.length > 0);
    if (!libres.length) continue;
    const menosUso = Math.min(...libres.map((c) => uso(c.x))), lejos = (h: string) => Math.abs(enMinutos(h) - enMinutos(meta));
    const turno = libres.filter((c) => uso(c.x) === menosUso).sort((a, b) => (a.x.p.carga ?? 0) - (b.x.p.carga ?? 0));
    // Si nadie tiene citas contadas o van iguales, decide la hora; si no, entran los de menos citas y entre ellos se reparten las horas.
    const corte = turno[Math.min(turno.length, metas.length - salida.length) - 1].x.p.carga ?? 0;
    const elegido = turno.filter((c) => (c.x.p.carga ?? 0) <= corte).map((c) => ({ ...c, hora: c.horas.slice().sort((a, b) => Number(salida.some((s) => s.hora === a)) - Number(salida.some((s) => s.hora === b)) || lejos(a) - lejos(b) || a.localeCompare(b))[0] }))
      .sort((a, b) => (exacta ? 0 : lejos(a.hora) - lejos(b.hora)))[0];
    usos.set(elegido.x.p.id, menosUso + 1);
    salida.push({ id: elegido.x.p.id, nombre: elegido.x.p.nombre, duracionMin: elegido.x.p.duracionMin, fecha, hora: elegido.hora, ...(elegido.x.p.carga ? { carga: elegido.x.p.carga } : {}) });
  }
  salida.sort((a, b) => a.hora.localeCompare(b.hora));
  // Con 3 quedan 2 a la vista. Si la hora que pidió no está libre, se ven las dos más cercanas (la más lejana va al final);
  // si está libre o no pidió una, se esconde la de quien tiene más citas (ver horasALaVista).
  if (hora !== null && !exacta && salida.length === 3) {
    const lejana = salida.reduce((x, s) => (Math.abs(enMinutos(s.hora) - hora) > Math.abs(enMinutos(x.hora) - hora) ? s : x));
    return [...salida.filter((s) => s !== lejana), lejana].map(({ carga: _carga, ...s }) => s);
  }
  return salida;
}
const TOCA = "¿Cuál te acomoda? Si prefieres otro día, hora o profesional, dímelo.";
const filasSugeridas = (xs: Sugerida[]) => xs.map((s, i) => `${i + 1}. *${s.hora}* con ${s.nombre.trim().split(" ").slice(0, 2).join(" ")}`).join("\n");
const SIN: ResultadoDisponibilidad = { tipo: "sin_consulta" };
export const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] as const;
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"] as const;
const DIAS_CLAVE: Record<string, number> = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };
const NUMEROS: Record<string, number> = { una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12 };
const MAX_NOMBRADOS = 4, MAX_PROFESIONALES = 12, MAX_DIAS_ADELANTE = 7, DURACION_BASE = 45;

type Franja = "manana" | "tarde" | "noche";
const RANGOS: Record<Franja, [number, number]> = { manana: [0, 12 * 60], tarde: [12 * 60, 19 * 60], noche: [19 * 60, 24 * 60] };

// ---------- fechas (calendario civil de Chile, sin depender de la zona del servidor)
const formatoChile = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export function ahoraChile(ms: number): { fecha: string; minutos: number } {
  const p = formatoChile.formatToParts(new Date(ms)), g = (t: string) => p.find((x) => x.type === t)!.value;
  return { fecha: `${g("year")}-${g("month")}-${g("day")}`, minutos: Number(g("hour")) * 60 + Number(g("minute")) };
}
const dias = (fecha: string) => { const [y, m, d] = fecha.split("-").map(Number); return Date.UTC(y, m - 1, d) / 86_400_000; };
const desdeDias = (n: number) => { const d = new Date(n * 86_400_000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`; };
export const sumar = (fecha: string, n: number) => desdeDias(dias(fecha) + n);
export const diaSemana = (fecha: string) => (((dias(fecha) + 4) % 7) + 7) % 7;
const fechaValida = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

// "hoy", "mañana" o "el viernes 6 de noviembre", respecto de la fecha de hoy en Chile.
export function textoDeFecha(f: string, hoy: string): string {
  return f === hoy ? "hoy" : f === sumar(hoy, 1) ? "mañana" : `el ${DIAS[diaSemana(f)]} ${Number(f.slice(8, 10))} de ${MESES[Number(f.slice(5, 7)) - 1]}`;
}

// ---------- interpretación del mensaje
interface Consulta { fecha: string; fechaExplicita: boolean; hora: number | null; franja: Franja | null; profesionales: Perfil[]; relativo: "despues" | "antes" | null; ultima?: boolean; todas?: boolean; rango?: { d: number; h: number; puntos: boolean } }
interface Perfil { id: string; nombre: string; link: string; duracionMin: number; /** Citas de 7 días atrás a 7 adelante. */ carga: number }

export function interpretarFecha(t: string, hoy: string): { fecha: string; explicita: boolean; resto: string } | "invalida" {
  // Errores comunes al escribir el mes ("dieciembre", "diciembe").
  let resto = t.replace(/\b(?:dieciembre|diciembe|dicimbre|disiembre)\b/g, "diciembre").replace(/\b(?:novienbre|nobiembre|noviembe)\b/g, "noviembre");
  // Una fecha con mes manda sobre todo lo demás: "sábado 5 de diciembre" es el 5, no el sábado más cercano.
  const conMes = /\b(?:(?:el )?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo) )?(?:el )?(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/.exec(resto);
  if (conMes) {
    const d = Number(conMes[1]), m = MESES.indexOf(conMes[2] as (typeof MESES)[number]) + 1;
    let y = Number(hoy.slice(0, 4));
    if (!fechaValida(y, m, d)) return "invalida";
    const armar = () => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (armar() < hoy) { y += 1; if (!fechaValida(y, m, d)) return "invalida"; }
    return { fecha: armar(), explicita: true, resto: resto.replace(conMes[0], " ") };
  }
  if (/\bpasado mañana\b/.test(resto)) return { fecha: sumar(hoy, 2), explicita: true, resto: resto.replace(/\bpasado mañana\b/, " ") };
  if (/\bmañana\b/.test(resto)) return { fecha: sumar(hoy, 1), explicita: true, resto: resto.replace(/\bmañana\b/, " ") };
  if (/\b(hoy|ahora|ahorita)\b/.test(resto)) return { fecha: hoy, explicita: true, resto: resto.replace(/\b(hoy|ahora|ahorita)\b/, " ") };
  const dia = /\b(?:el |este |(proximo |próximo ))?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b( (?:que viene|de la (?:proxima|otra|siguiente) semana|de la semana que viene))?/.exec(resto);
  if (dia) {
    const objetivo = DIAS_CLAVE[dia[2]], actual = diaSemana(hoy);
    let faltan = (objetivo - actual + 7) % 7;
    // "El próximo sábado" dicho un sábado es el de la otra semana, no hoy.
    if (faltan === 0 && (dia[1] || dia[3])) faltan = 7;
    return { fecha: sumar(hoy, faltan), explicita: true, resto: resto.replace(dia[0], " ") };
  }
  const num = /\bel (\d{1,2})\b(?! ?(?::|h\b|am\b|pm\b|hrs\b))/.exec(resto);
  if (num) {
    const d = Number(num[1]); let [y, m] = hoy.split("-").map(Number);
    const hoyDia = Number(hoy.split("-")[2]);
    if (d < hoyDia) { m += 1; if (m === 13) { m = 1; y += 1; } }
    if (!fechaValida(y, m, d)) return "invalida";
    return { fecha: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, explicita: true, resto: resto.replace(num[0], " ") };
  }
  return { fecha: hoy, explicita: false, resto };
}

/** "las 1545" o "las 15.45" → "las 15:45". */
export const separarHora = (t: string) => t.replace(/\b(las?) ([01]?\d|2[0-3])[.h]?([0-5]\d)\b/g, "$1 $2:$3");

// Hora pedida en minutos desde medianoche, o null. Sin am/pm: 1 a 8 se entiende de tarde, 9 a 11 de mañana.
function interpretarHora(texto: string, franja: Franja | null): number | null | "invalida" {
  const t = separarHora(texto);
  let h: number | null = null, m = 0, meridiano: string | null = null, hallada = false;
  const palabra = /\b(?:a|cer[cd]a (?:de|a)|alrededor de|tipo) las? (una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b(?: y (media|cuarto))?/.exec(t);
  const r1 = /\b(?:a la|a las|tipo|tipo las|como a la|como a las|para la|para las|a eso de las|alrededor de las|cer[cd]a (?:de|a) las?)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|hrs|hs|h)?\b/.exec(t);
  const r2 = /\b(\d{1,2}):(\d{2})\s*(am|pm|hrs|hs|h)?\b/.exec(t);
  const r3 = /\b(\d{1,2})\s*(am|pm)\b/.exec(t);
  if (/\bmediodia\b/.test(t)) { h = 12; hallada = true; }
  else if (palabra) { h = NUMEROS[palabra[1]]; m = palabra[2] === "media" ? 30 : palabra[2] === "cuarto" ? 15 : 0; hallada = true; }
  else if (r1) { h = Number(r1[1]); m = r1[2] ? Number(r1[2]) : 0; meridiano = r1[3] ?? null; hallada = true; }
  else if (r2) { h = Number(r2[1]); m = Number(r2[2]); meridiano = r2[3] ?? null; hallada = true; }
  else if (r3) { h = Number(r3[1]); meridiano = r3[2]; hallada = true; }
  if (!hallada) return null;
  if (h === null || h < 0 || h > 23 || m < 0 || m > 59) return "invalida";
  if (meridiano === "pm" && h < 12) h += 12;
  else if (meridiano === "am" && h === 12) h = 0;
  else if (!meridiano && h >= 1 && h <= 11) {
    if (franja === "tarde" || franja === "noche") h += 12;
    else if (franja !== "manana" && h <= 8) h += 12;
  }
  if (h === 0) return "invalida";
  return h * 60 + m;
}

// "entre las 14 o las 15 hrs", "a las 14 o a las 15", "entre las 14 y las 16": un tramo de horas en vez de una hora suelta.
// Sin am/pm: 1 a 8 se entiende de tarde (como en las horas sueltas); si la franja dice "mañana", se respeta.
function interpretarRango(t: string, franja: Franja | null): { d: number; h: number; puntos: boolean } | null {
  const m = /\b(?:entre|a)\s+las?\s+(\d{1,2})(?::(\d{2}))?\s*(?:hrs|hs|h)?\s+(y|o|e|a)\s+(?:a\s+)?(?:las?\s+)?(\d{1,2})(?::(\d{2}))?\s*(?:hrs|hs|h)?\b/.exec(t);
  if (!m) return null;
  const conv = (h: number, mi: number) => (h >= 1 && h <= 8 && franja !== "manana") || ((franja === "tarde" || franja === "noche") && h >= 1 && h <= 11) ? h + 12 : h;
  const h1 = Number(m[1]), h2 = Number(m[4]), m1 = m[2] ? Number(m[2]) : 0, m2 = m[5] ? Number(m[5]) : 0;
  if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59) return null;
  const a = conv(h1, m1) * 60 + m1, b = conv(h2, m2) * 60 + m2;
  const [desde, hasta] = a <= b ? [a, b] : [b, a];
  return desde > 0 && hasta - desde <= 6 * 60 ? { d: desde, h: hasta, puntos: m[3] === "o" } : null;
}

function perfilesDe(datos: DatosFaq | null): Perfil[] {
  const lista = Array.isArray(datos?.profesionales) ? datos!.profesionales! : [];
  return lista
    .filter((p) => p && typeof p.id === "string" && p.id && datoSeguro(p.nombre) && datoSeguro(p.link))
    .slice(0, MAX_PROFESIONALES)
    .map((p) => ({ id: p.id!, nombre: p.nombre.trim(), link: p.link.trim(), duracionMin: Number.isInteger(p.duracionMin) && p.duracionMin! >= 5 && p.duracionMin! <= 240 ? p.duracionMin! : DURACION_BASE, carga: typeof p.citas === "number" ? p.citas : 0 }));
}
const sinTildes = (s: string) => s.normalize("NFD").replace(/([aeiou])[̀-ͯ]+/g, "$1").normalize("NFC").toLowerCase();

export function profesionalesMencionados<T extends { nombre: string }>(t: string, perfiles: T[]): T[] {
  const palabras = Array.from(new Set(t.split(/[^a-zñ0-9]+/).filter((w) => w.length >= 3)));
  // Gana quien calza con más palabras del nombre ("dylan perez" es Dylan Perez, no Enzo Perez, aunque compartan el apellido).
  // Nombrar a varios vale: "Vicente Espinosa o Bleiner" son dos personas, aunque una venga con apellido.
  const usadas = perfiles.map((p) => { const toks = sinTildes(p.nombre).split(" ").filter((x) => x.length >= 3); return palabras.filter((w) => toks.some((tok) => palabraCalza(w, tok))); });
  const coinciden = perfiles.filter((_, i) => usadas[i].some((w) => !usadas.some((o) => o.length > usadas[i].length && o.includes(w))));
  return coinciden.length <= MAX_NOMBRADOS ? coinciden : [];
}

/** "¿Y Vicente? ¿O Bleiner?", "o sea Nicolás", "no, con Dylan": solo nombra personas; pregunta por sus horas. */
const RELLENO = new Set("y e o u ni con de el la los las osea sea digo perdon mejor entonces prefiero quiero quisiera para hola oye pero no si tambien tampoco que tal alguno alguna esta estan porfa favor por me gustaria seria puede ser barbero barberos profesional hay algo tu tus a al ver".split(" "));
function soloNombra(t: string, mencionados: Perfil[]): boolean {
  const toks = mencionados.flatMap((p) => sinTildes(p.nombre).split(" ").filter((x) => x.length >= 3));
  return mencionados.length > 0 && sinTildes(t).split(/[^a-zñ0-9]+/).filter(Boolean).every((w) => RELLENO.has(w) || (w.length >= 3 && toks.some((tok) => palabraCalza(w, tok))));
}
/** "¿Qué horas tiene?", "quiero saber las horas que tiene": pide verlas, no que le pregunten en qué horario. */
const VER_HORAS = /\bqu?[eé] horas? (?:tiene|tienen|tendra|le quedan?|esta|estan)\b|\blas horas (?:que tiene|que tienen|que le quedan|disponibles)\b/;
/** "La primera", "lo antes posible": manda la hora, no el reparto entre barberos. */
const LO_ANTES = /\b(?:primera|pr[oó]xim[ao]|siguiente|lo antes posible|cuanto antes|lo m[aá]s pronto|m[aá]s pronta|m[aá]s cercana|urgente|ahora|ahorita|altiro|al tiro)\b/i;
const PRIMER_DISPONIBLE = /\b(primer(o)? (profesional )?disponible|cualquier(a)? (profesional|barbero)|con quien sea|quien tenga (hora|disponible))\b/;
const PALABRA_HORA = /\b(hora|horas|cupo|cupos|disponib\w*|libre|libres|espacio|espacios|hueco|huecos|atiende|atienden|tiene|tienen|hay|queda|quedan|puede|pueden|agendar|reservar|cita|turno)\b/;
const PREGUNTA_HORARIO = /\b(abren|abre|abrir|abierto|abiertos|cierran|cierra|cerrar|cerrado|atencion|horario|horarios)\b/;
const NO_CONSULTA = /\b(cancelar|cancelo|cancela|anular|anulo|anula|cambiar|cambio|cambia|reagendar|reprogramar|mover|modificar|cuanto|cuesta|cuestan|precio|precios|valor|vale|descuento)\b/;

// "La más tarde", "la última hora", "lo más cerca del cierre": la hora libre más cercana a la noche (no "las que siguen a las ya dadas").
const LA_ULTIMA = /\b(?:la|lo|el|las)(?: (?:hora|horas|horario|cupo|turno))? m[aá]s tarde\b|(?<![a-zñáéíóú])[uú]ltim[ao]s? (?:hora|horas|horario|horarios|cupo|cupos|turno|disponib\w*|que (?:tengan|tenga|tienes|tienen|haya|quede|queden))|\bm[aá]s (?:cerca|cercan[ao]) (?:del?|al) (?:cierre|la noche)\b/;

// "Muéstrame todas sus horas": la lista completa de la persona de la que se está hablando.
const TODAS = /\b(?:todas?|todos)\b(?: (?:sus|las|los|tus))? (?:horas|horarios|cupos)(?: disponibles)?\b|\b(?:horas|horarios|cupos) completos?\b/;

// Tras una oferta: "¿qué hora más tiene?", "¿otras horas?", "¿qué más hay?" piden el resto de las horas de esa persona.
const OTRAS_HORAS = /\b(?:otras?|mas) (?:horas?|horarios?|cupos?)\b(?! (?:tarde|temprano))|\b(?:horas?|horarios?|cupos?) mas\b(?! (?:tarde|temprano))|\bque (?:mas|otras?) (?:tiene|tienen|hay)\b/;

function interpretar(t: string, hoy: string, perfiles: Perfil[], seguimiento = false): Consulta | null {
  if (PREGUNTA_HORARIO.test(t.replace(TODAS, " horas ").replace(seguimiento ? OTRAS_HORAS : /$^/, " horas ")) || NO_CONSULTA.test(t)) return null;
  let franja: Franja | null = null;
  // Tras una oferta, "tarde" / "noche" / "y en la tarde" sueltos piden esa franja con la misma persona y fecha (antes caían en las preguntas frecuentes).
  if (seguimiento) {
    const solo = /^(?:y\s+)?(?:(?:en|por|para|de)\s+la\s+)?(tarde|noche)(?:\s+nom[aá]s|\s+no m[aá]s|\s+porfa|\s+por favor)?[\s?!.]*$/.exec(t.trim());
    if (solo) franja = solo[1] as Franja;
  }
  let texto = t.replace(/\b(?:en|por|de|durante|esta) la (mañana|tarde|noche)\b/g, (_, f: string) => { franja = f === "mañana" ? "manana" : (f as Franja); return " "; });
  texto = texto.replace(/\besta (mañana|tarde|noche)\b/g, (_, f: string) => { franja = f === "mañana" ? "manana" : (f as Franja); return " hoy "; });
  if (/\btemprano\b/.test(texto) && !/\bm[aá]s temprano\b/.test(texto)) { franja = "manana"; texto = texto.replace(/\btemprano\b/, " "); }
  // Seguimiento de una oferta: "tarde", "de tarde", "tarde porfa" o "noche" a secas son un horario (no "más tarde", que se mide contra las horas ya dadas).
  if (seguimiento && !franja) {
    const suelta = /(?<!m[aá]s )(?<![a-zñáéíóú])(tarde|noche)\b/.exec(texto);
    if (suelta) { franja = suelta[1] as Franja; texto = texto.replace(suelta[0], " "); }
  }
  const ultima = LA_ULTIMA.test(texto);
  const otras = seguimiento && OTRAS_HORAS.test(texto);
  const todas = otras || (TODAS.test(texto) && (seguimiento || profesionalesMencionados(t, perfiles).length > 0));
  if (otras) texto = texto.replace(OTRAS_HORAS, " horas ");
  else if (todas) texto = texto.replace(TODAS, " horas ");
  if (ultima) texto = texto.replace(LA_ULTIMA, " hora ");
  const f = interpretarFecha(texto, hoy);
  if (f === "invalida") return null;
  const rango = interpretarRango(f.resto, franja);
  const hora = rango ? rango.d : interpretarHora(f.resto, franja);
  if (hora === "invalida") return null;
  const mencionados = profesionalesMencionados(t, perfiles);
  const generica = PRIMER_DISPONIBLE.test(t) || /\b(tienen|tiene|hay|quedan|queda|alguna|algun)\b.*\b(hora|horas|cupo|cupos|espacio|espacios)\b|\b(hora|horas|cupo|cupos)\b.*\b(disponible|disponibles)\b|\b(primera|primer|proxima|proximo|siguiente|mas cercana|mas pronta)\b.*\b(hora|cupo)\b/.test(t);
  const verHoras = hora === null && !franja && VER_HORAS.test(t) && (mencionados.length > 0 || seguimiento);
  const rel = ultima ? null : /\bm[aá]s (tarde|temprano)\b/.exec(t);
  const relativo: "despues" | "antes" | null = rel ? (rel[1] === "tarde" ? "despues" : "antes") : null;
  // Con una oferta reciente, un horario suelto ("en la tarde", "a las 4", "más tarde") se entiende como seguimiento.
  const pide = todas || verHoras || soloNombra(t, mencionados) || soloNombra(f.resto, mencionados) || ultima || PRIMER_DISPONIBLE.test(t) || (mencionados.length > 0 && hora !== null) || (PALABRA_HORA.test(t) && (mencionados.length > 0 || f.explicita || hora !== null || franja !== null || generica)) || (seguimiento && (franja !== null || hora !== null || relativo !== null || (f.explicita && t.split(" ").length <= 6)));
  if (!pide) return null;
  // Con una hora concreta ("a las 7 de la tarde") la franja solo sirve para saber si es am o pm: no se usa para filtrar (las 19:00 caen en "noche").
  return { fecha: f.fecha, fechaExplicita: f.explicita, hora, franja: hora !== null && !rango ? null : franja, profesionales: mencionados, relativo, ...(ultima ? { ultima } : {}), ...((todas || verHoras) && hora === null ? { todas: true } : {}), ...(rango ? { rango } : {}) };
}

// ---------- redacción (pensada para leerse bien en WhatsApp: nombres en negrita, una idea por línea, link en su propia línea)
const MAX_HORAS = 3, MAX_HORAS_DIA = 6, MAX_OTROS = 3, MAX_PROFESIONALES_LISTA = 3;
const nombreNegrita = (n: string) => `*${n}*`;
const horasTxt = (a: string[]) => a.join(" · ");
const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const minutosDe = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
// Las horas más cercanas a la pedida (o las primeras si no pidió hora), en orden cronológico.
function cercanos(horas: string[], hora: number | null, max: number): string[] {
  if (horas.length <= max) return horas.slice(0, max);
  if (hora === null) return horas.slice(0, max);
  return horas.slice().sort((a, b) => Math.abs(minutosDe(a) - hora) - Math.abs(minutosDe(b) - hora)).slice(0, max).sort();
}
const horasDe = (r: HorasLibres, franja: Franja | null) => r.slots.map((s) => s.slice(11, 16)).filter((h) => {
  if (!franja) return true;
  const m = minutosDe(h); return m >= RANGOS[franja][0] && m < RANGOS[franja][1];
});
/** Horas agrupadas por parte del día. Con `max`, solo algunas de cada parte. */
const porFranja = (horas: string[], max = 99) => ([["En la mañana", "manana"], ["En la tarde", "tarde"], ["En la noche", "noche"]] as const).map(([t, f]) => [t, horas.filter((h) => minutosDe(h) >= RANGOS[f][0] && minutosDe(h) < RANGOS[f][1])] as const).filter(([, hs]) => hs.length > 0).map(([t, hs]) => `• ${t}: ${horasTxt(repartidas(hs, max))}`).join("\n");
const bloque = (...partes: Array<string | null | false>) => partes.filter((x): x is string => !!x).join("\n\n");

async function responderDisponibilidadBase(texto: unknown, datos: DatosFaq | null, deps: DependenciasDisponibilidad): Promise<ResultadoDisponibilidad> {
  let t = mensajeAdmitido(texto);
  // En un seguimiento, la pregunta "¿Más tarde no tienen?" lleva un "no" que el filtro rechaza: se lee sin él.
  if (!t && deps.fechaPorDefecto && typeof texto === "string" && /\?\s*$/.test(texto.trim())) t = mensajeAdmitido(texto.replace(/\bno\b/gi, " "));
  // "No, con Dylan": corrige la persona; el "no" del principio no cambia lo que pide.
  if (!t && typeof texto === "string") { const sinNo = mensajeAdmitido(texto.replace(/^\s*no[\s,.]+/i, "")), ps = perfilesDe(datos); if (sinNo && soloNombra(sinNo, profesionalesMencionados(sinNo, ps))) t = sinNo; }
  if (!t) return SIN;
  let perfiles = perfilesDe(datos);
  // Servicio pedido: solo quienes lo hacen, con la duración del servicio (un servicio de 3 horas no puede empezar a las 21:15 si cierra a las 22:00).
  if (deps.servicio) {
    const sv = deps.servicio;
    const hacen = new Map((datos?.profesionales ?? []).map((p) => [p.id, p.serviciosIds] as const));
    perfiles = perfiles.filter((p) => { const l = hacen.get(p.id); return !Array.isArray(l) || l.includes(sv.id); }).map((p) => ({ ...p, duracionMin: sv.duracionMin }));
  }
  if (perfiles.length === 0) return SIN;
  // "4 de la tarde ?", "10 de la mañana": es una hora aunque no diga "a las".
  t = t.replace(/(^|[^\d:])(?<!las? )(\d{1,2})( (?:y media|y cuarto))? (?=de la (?:mañana|manana|tarde|noche)\b)/g, (_, a: string, h: string, f?: string) => `${a}a las ${h}${f ? (f.includes("media") ? ":30" : ":15") : ""} `);
  // Solo el nombre de un profesional ("felipe meza", "con Matías"): se entiende como "¿tiene horas?" y se le muestran las suyas.
  {
    const sinCon = sinTildes(t).replace(/^(?:con|para|quiero con|quiero hora con|hora con|agendame con|agendame|me agendas con)\s+/, "").trim();
    const ws = sinCon.split(/\s+/).filter(Boolean);
    if (ws.length >= 1 && ws.length <= 3) {
      const dueños = perfiles.filter((p) => { const toks = sinTildes(p.nombre).split(" ").filter((x) => x.length >= 3); return ws.every((w) => toks.some((tok) => palabraCalza(w, tok))); });
      if (dueños.length === 1) t = `${sinTildes(dueños[0].nombre)} tiene hora`;
    }
  }
  const ahora = ahoraChile(deps.ahora());
  const seguimiento = !!deps.fechaPorDefecto;
  const q = interpretar(t, ahora.fecha, perfiles, seguimiento);
  if (!q) return SIN;
  if (seguimiento && q.profesionales.length === 0 && deps.profesionalPorDefecto) {
    const previo = perfiles.find((x) => x.id === deps.profesionalPorDefecto);
    if (previo) q.profesionales = [previo];
  }
  if (!q.fechaExplicita && deps.fechaPorDefecto) q.fecha = deps.fechaPorDefecto;
  const general = datos?.negocio.linkReserva && datoSeguro(datos.negocio.linkReserva) ? datos.negocio.linkReserva.trim() : null;
  const completa = (f: string) => `${DIAS[diaSemana(f)]} ${Number(f.slice(8, 10))} de ${MESES[Number(f.slice(5, 7)) - 1]}`;
  // "mañana" lleva la fecha: pasada la medianoche, "mañana" puede ser el mismo día para quien escribe.
  const dia = (f: string) => (f === ahora.fecha ? "hoy" : f === sumar(ahora.fecha, 1) ? `mañana (${completa(f)})` : `el ${completa(f)}`);
  const notaMadrugada = ahora.minutos < 6 * 60 && q.fecha === sumar(ahora.fecha, 1) ? "¿O a qué día te refieres?" : null;
  const conNota = (c: string) => (notaMadrugada ? `${notaMadrugada}\n\n${c}` : c);
  const ofrecidas = (deps.horasOfrecidas ?? []).map(minutosDe);
  const aplicarRelativo = (horas: string[]) => {
    if (!q.relativo || ofrecidas.length === 0) return horas;
    return q.relativo === "despues" ? horas.filter((h) => minutosDe(h) > Math.max(...ofrecidas)) : horas.filter((h) => minutosDe(h) < Math.min(...ofrecidas));
  };
  // "Más tarde" / "más temprano" se miden contra las horas ya dadas, que son de la fecha de la oferta: otros días no se filtran.
  const horasQ = (r: HorasLibres, f: string = q.fecha) => (f === q.fecha ? aplicarRelativo(horasDe(r, q.franja)) : horasDe(r, q.franja));
  const franjaTxt = q.franja === "manana" ? " en la mañana" : q.franja === "tarde" ? " en la tarde" : q.franja === "noche" ? " en la noche" : "";
  const consultar = async (p: Perfil, f: string): Promise<HorasLibres> => deps.horasLibres(p.id, f, p.duracionMin);
  const consultarTodos = (ps: Perfil[], f: string) => Promise.all(ps.map(async (p) => ({ p, r: await consultar(p, f) })));
  const hh = q.hora === null ? null : hhmm(q.hora);
  const fueraDeVentana = (enlace: string, de: string) => `Esa fecha todavía no está abierta para reservar.\n\nPuedes ver las fechas disponibles${de} aquí:\n${enlace}`;

  // ---- "la más tarde": la última hora libre del día (o del primer día siguiente que tenga), de quien se pidió o de todos
  if (q.ultima && q.hora === null) {
    const revisados = q.profesionales.length > 0 ? q.profesionales : perfiles;
    for (let i = 0; i <= MAX_DIAS_ADELANTE; i++) {
      const f = sumar(q.fecha, i), res = await consultarTodos(revisados, f);
      if (res.some(({ r }) => r.fueraDeVentana)) break;
      const con = res.map(({ p, r }) => ({ p, horas: horasDe(r, q.franja).sort() })).filter((x) => x.horas.length > 0)
        .sort((a, b) => b.horas[b.horas.length - 1].localeCompare(a.horas[a.horas.length - 1]));
      if (con.length === 0) continue;
      const fin = (x: (typeof con)[number]) => x.horas[x.horas.length - 1];
      const tope = fin(con[0]), vistos = con.slice(0, MAX_OTROS);
      const sinDia = i > 0 ? `${mayus(dia(q.fecha))} no hay horas disponibles${franjaTxt}.` : null;
      const opciones = vistos.map((x) => ({ id: x.p.id, nombre: x.p.nombre, duracionMin: x.p.duracionMin, fecha: f, horas: x.horas.slice(-MAX_HORAS_OFRECIDAS) }));
      if (revisados.length === 1) {
        const P = con[0].p, antes = con[0].horas.slice(-MAX_HORAS, -1);
        return { tipo: "respuesta", texto: bloque(sinDia, `Lo más tarde que tiene ${nombreNegrita(P.nombre)} ${dia(f)}${franjaTxt} es a las *${tope}*.`, antes.length > 0 && `Un poco antes también tiene: ${horasTxt(antes)}`, conNota(`¿Quieres que te agende? Dime a qué hora y te pido tus datos.\nO reserva tú aquí: ${P.link}`)), oferta: { horaExacta: antes.length > 0 ? null : tope, opciones } };
      }
      const quienes = con.filter((x) => fin(x) === tope).slice(0, MAX_OTROS).map((x) => nombreNegrita(x.p.nombre)).join(" o ");
      const resto = vistos.filter((x) => fin(x) !== tope).map((x) => `• ${nombreNegrita(x.p.nombre)}: ${fin(x)}`).join("\n");
      const enlace = general ?? con[0].p.link;
      return { tipo: "respuesta", texto: bloque(sinDia, `La hora más tarde ${dia(f)}${franjaTxt} es a las *${tope}* con ${quienes}.`, !!resto && `Otras de las últimas horas:\n${resto}`, conNota(`¿Quieres que te agende? Dime con quién y a qué hora.\nO reserva tú aquí: ${enlace}`)), oferta: { horaExacta: null, opciones } };
    }
    return { tipo: "respuesta", texto: bloque(`No hay horas disponibles ${dia(q.fecha)} ni en los próximos días.`, `Puedes revisar la agenda aquí:\n${general ?? revisados[0].link}`) };
  }

  // ---- con un profesional concreto
  if (q.profesionales.length === 1) {
    const P = q.profesionales[0], N = nombreNegrita(P.nombre);
    const r = await consultar(P, q.fecha);
    if (r.fueraDeVentana) return { tipo: "respuesta", texto: fueraDeVentana(P.link, ` de ${P.nombre}`) };
    const propias = horasQ(r);
    if (q.todas && propias.length > 0) {
      return { tipo: "respuesta", texto: bloque(`Estas son todas las horas de ${N} ${dia(q.fecha)}${franjaTxt}:\n${propias.length > 8 ? porFranja(propias) : horasTxt(propias)}`, conNota(`¿Quieres que te agende? Dime a qué hora y te pido tus datos.\nO reserva tú aquí: ${P.link}`)), oferta: { horaExacta: null, opciones: [{ id: P.id, nombre: P.nombre, duracionMin: P.duracionMin, fecha: q.fecha, horas: propias }] } };
    }
    // Con una sola hora basta un "sí"; con varias hay que decir cuál (un "sí" no sabría elegir).
    const cierreCon = (varias: boolean) => conNota(varias
      ? `¿Quieres que te agende? Dime a qué hora y te pido tus datos.\nO reserva tú aquí: ${P.link}`
      : `¿Quieres que te agende? Responde *sí* y te pido tus datos.\nO reserva tú aquí: ${P.link}`);
    const cierre = cierreCon(hh === null && propias.length > 1);
    // ---- un tramo ("entre las 14 o las 15"): primero las horas dentro del tramo; si no hay, las cercanas; si no, las más próximas del día
    if (q.rango && propias.length > 0) {
      const { d, h, puntos } = q.rango, centro = (d + h) / 2;
      const ofertaR = { horaExacta: null, opciones: [{ id: P.id, nombre: P.nombre, duracionMin: P.duracionMin, fecha: q.fecha, horas: propias.slice(0, MAX_HORAS_OFRECIDAS) }] };
      const lista = (hs: string[]) => hs.map((x) => `*${x}*`).join(" / ");
      const pick = (hs: string[]) => hs.slice().sort((a, b) => Math.abs(minutosDe(a) - centro) - Math.abs(minutosDe(b) - centro)).slice(0, 3).sort();
      // "14 o 15" son dos horas puntuales; "entre las 14 y las 16" es un tramo completo.
      const dentro = propias.filter((x) => (puntos ? minutosDe(x) === d || minutosDe(x) === h : minutosDe(x) >= d && minutosDe(x) <= h));
      const cerca = propias.filter((x) => minutosDe(x) >= d - 45 && minutosDe(x) <= h + 45);
      const enlace = `También te dejamos el link de ${P.nombre.split(" ")[0]} para que veas los horarios disponibles:\n${P.link}`;
      if (dentro.length > 0) return { tipo: "respuesta", texto: conNota(bloque(`Sí, tenemos disponible ${dia(q.fecha)} a las ${lista(pick(dentro))}.\n¿Qué horario te gustaría reservar?`, enlace)), oferta: ofertaR };
      if (cerca.length > 0) return { tipo: "respuesta", texto: conNota(bloque(`Sí, tenemos disponible ${dia(q.fecha)} a las ${lista(pick(cerca))}.\n¿Qué horario te gustaría reservar?`, enlace)), oferta: ofertaR };
      return { tipo: "respuesta", texto: conNota(bloque(`Lo siento, no tenemos en ese horario. Lo más cercano ${dia(q.fecha)} es a las ${lista(pick(propias))}.\n¿Te sirve alguna de estas?`, enlace)), oferta: ofertaR };
    }
    if (hh !== null && propias.includes(hh)) {
      const otras = cercanos(propias.filter((h) => h !== hh), q.hora, MAX_HORAS);
      return { tipo: "respuesta", texto: bloque(`Sí, ${N} tiene disponible ${dia(q.fecha)} a las *${hh}*.`, otras.length > 0 && `También tiene: ${horasTxt(otras)}`, cierre), oferta: { horaExacta: hh, opciones: [{ id: P.id, nombre: P.nombre, duracionMin: P.duracionMin, fecha: q.fecha, horas: propias.slice(0, MAX_HORAS_OFRECIDAS) }] } };
    }
    if (hh === null && propias.length) {
      const oferta = { horaExacta: null, opciones: [{ id: P.id, nombre: P.nombre, duracionMin: P.duracionMin, fecha: q.fecha, horas: propias.slice(0, MAX_HORAS_OFRECIDAS) }] };
      if (propias.length > MAX_HORAS_DIA && !q.franja && !q.relativo) {
        // Muchas horas: se muestran algunas de cada parte del día (preguntar "¿en qué horario buscas?" sin mostrar nada obligaba a preguntar de nuevo).
        return { tipo: "respuesta", texto: bloque(`Sí, ${N} tiene horas ${dia(q.fecha)}. Algunas son:\n${porFranja(propias, 3)}`, conNota(`¿Cuál te acomoda? Si buscas otra, dime a qué hora.\nTodas sus horas: ${P.link}`)), oferta };
      }
      const lista = `${N} tiene disponible ${dia(q.fecha)}${franjaTxt}:\n${horasTxt(propias.slice(0, MAX_HORAS_DIA))}${propias.length > MAX_HORAS_DIA ? ` · y ${propias.length - MAX_HORAS_DIA} más` : ""}`;
      return { tipo: "respuesta", texto: bloque(lista, cierre), oferta };
    }
    if (hh === null && propias.length === 0 && (q.franja || q.relativo)) {
      const todas = horasDe(r, null);
      if (todas.length) {
        const oferta = { horaExacta: null, opciones: [{ id: P.id, nombre: P.nombre, duracionMin: P.duracionMin, fecha: q.fecha, horas: todas.slice(0, MAX_HORAS_OFRECIDAS) }] };
        if (q.relativo) {
          const tope = q.relativo === "despues" ? Math.max(...ofrecidas) : Math.min(...ofrecidas);
          const hhmmTope = `${String(Math.floor(tope / 60)).padStart(2, "0")}:${String(tope % 60).padStart(2, "0")}`;
          return { tipo: "respuesta", texto: bloque(`${N} no tiene horas ${q.relativo === "despues" ? "más tarde" : "más temprano"} de las ${hhmmTope} ${dia(q.fecha)}.`, conNota(`O revisa sus horas aquí: ${P.link}`)), oferta };
        }
        // Pidió un horario en el que no atiende: no se lista el resto del día; se dice cuál es lo más cercano.
        const [desde, hasta] = RANGOS[q.franja as Franja];
        const cerca = cercanos(todas, Math.round((desde + hasta) / 2), 2).map((h) => `*${h}*`).join(" y a las ");
        const texto = `${N} no tiene horas disponibles${franjaTxt} ${dia(q.fecha)}.\nLas más cercanas son a las ${cerca}.\nDime a cuál prefieres y te pido tus datos.\nO revisa sus horas aquí: ${P.link}`;
        return { tipo: "respuesta", texto: conNota(texto), oferta };
      }
    }
    let cabecera: string, siguiente: string | null = null;
    const opciones: OpcionOfrecida[] = [];
    if (propias.length && hh !== null) {
      const cerca = cercanos(propias, q.hora, 2).map((h) => `*${h}*`).join(" y a las ");
      const corto = `${N} no tiene a las ${hh} ${dia(q.fecha)}, pero sí a las ${cerca}.\nDime a cuál prefieres y te pido tus datos.\nO revisa sus horas aquí: ${P.link}`;
      return { tipo: "respuesta", texto: conNota(corto), oferta: { horaExacta: null, opciones: [{ id: P.id, nombre: P.nombre, duracionMin: P.duracionMin, fecha: q.fecha, horas: propias.slice(0, MAX_HORAS_OFRECIDAS) }] } };
    }
    if (propias.length) { cabecera = `A las ${hh} ${N} no tiene hora ${dia(q.fecha)}.\nHoras más cercanas: ${horasTxt(cercanos(propias, q.hora, MAX_HORAS))}`; opciones.push({ id: P.id, nombre: P.nombre, duracionMin: P.duracionMin, fecha: q.fecha, horas: propias.slice(0, MAX_HORAS_OFRECIDAS) }); }
    else {
      cabecera = r.cerrado ? `${N} no atiende ${dia(q.fecha)}.` : `${N} no tiene horas disponibles ${dia(q.fecha)}.`;
      let prox: { f: string; horas: string[] } | null = null;
      for (let i = 1; i <= MAX_DIAS_ADELANTE && !prox; i++) {
        const f = sumar(q.fecha, i), rr = await consultar(P, f);
        if (rr.fueraDeVentana) break;
        const horas = horasQ(rr, f);
        if (horas.length) prox = { f, horas };
      }
      // "Su hora más próxima" es desde HOY: si antes del día preguntado ya tiene horas ("preguntó por el martes y mañana tiene"), esa va primero.
      let antes: { f: string; horas: string[] } | null = null;
      for (let f = ahora.fecha, i = 0; f < q.fecha && i < MAX_DIAS_ADELANTE && !antes; f = sumar(f, 1), i++) {
        const horas = horasQ(await consultar(P, f), f);
        if (horas.length) antes = { f, horas };
      }
      if (antes) { siguiente = `Su hora más próxima es ${dia(antes.f)}:\n${horasTxt(cercanos(antes.horas, q.hora, MAX_HORAS))}${prox ? `\n\nDespués de esa fecha vuelve a tener horas ${dia(prox.f)}.` : ""}`; opciones.push({ id: P.id, nombre: P.nombre, duracionMin: P.duracionMin, fecha: antes.f, horas: antes.horas.slice(0, MAX_HORAS_OFRECIDAS) }); }
      else if (prox) { siguiente = `Su próxima disponibilidad es ${dia(prox.f)}:\n${horasTxt(cercanos(prox.horas, q.hora, MAX_HORAS))}`; opciones.push({ id: P.id, nombre: P.nombre, duracionMin: P.duracionMin, fecha: prox.f, horas: prox.horas.slice(0, MAX_HORAS_OFRECIDAS) }); }
      else if (r.cerrado) siguiente = "No tiene horas disponibles en los próximos días.";
      else cabecera = `${N} no tiene horas disponibles ${dia(q.fecha)} ni en los próximos días.`;
    }
    const otros = (await consultarTodos(perfiles.filter((p) => p.id !== P.id), q.fecha))
      .map(({ p, r: rr }) => ({ p, horas: horasQ(rr) })).filter((x) => x.horas.length > 0)
      .sort((a, b) => Number(b.horas.includes(hh ?? "")) - Number(a.horas.includes(hh ?? "")) || a.p.carga - b.p.carga)
      .slice(0, MAX_OTROS);
    const bloqueOtros = otros.length ? `Otros profesionales disponibles ${dia(q.fecha)}:\n${otros.map((x) => `• ${nombreNegrita(x.p.nombre)}: ${horasTxt(cercanos(x.horas, q.hora, MAX_HORAS))}`).join("\n")}` : null;
    for (const x of otros) opciones.push({ id: x.p.id, nombre: x.p.nombre, duracionMin: x.p.duracionMin, fecha: q.fecha, horas: x.horas.slice(0, MAX_HORAS_OFRECIDAS) });
    return { tipo: "respuesta", texto: bloque(cabecera, siguiente, !seguimiento && bloqueOtros, cierreCon(opciones.reduce((a, o) => a + o.horas.length, 0) > 1), !seguimiento && otros.length > 0 && general && `O elige a otro profesional aquí:\n${general}`), ...(opciones.length > 0 ? { oferta: { horaExacta: null, opciones } } : {}) };
  }

  // ---- sin profesional (o varios con el mismo nombre): se revisan todos
  if (!general) return SIN;
  const revisados = q.profesionales.length > 1 ? q.profesionales : perfiles;
  const dia1 = await consultarTodos(revisados, q.fecha);
  if (dia1.some(({ r }) => r.fueraDeVentana)) return { tipo: "respuesta", texto: fueraDeVentana(general, "") };
  const con = dia1.map(({ p, r }) => ({ p, horas: horasQ(r) })).filter((x) => x.horas.length > 0).sort((a, b) => a.p.carga - b.p.carga); // "con cualquiera" es quien tiene menos citas
  // Nombró a varios ("¿y Vicente? ¿o Bleiner?"): las horas de cada uno, y si alguien no tiene ese día, cuándo tiene.
  if (q.profesionales.length > 1 && hh === null && !q.relativo) {
    const lineas: string[] = [], opciones: OpcionOfrecida[] = [], sugeridas: Sugerida[] = [], porPersona = q.profesionales.length > 2 ? 2 : 3;
    for (const p of q.profesionales) {
      let f = q.fecha, horas = con.find((x) => x.p.id === p.id)?.horas ?? [];
      for (let i = 1; i <= MAX_DIAS_ADELANTE && horas.length === 0; i++) { const rr = await consultar(p, sumar(q.fecha, i)); if (rr.fueraDeVentana) break; const hs = horasQ(rr, sumar(q.fecha, i)); if (hs.length) { f = sumar(q.fecha, i); horas = hs; } }
      const vistas = repartidas(horas, porPersona), N = nombreNegrita(p.nombre);
      lineas.push(!horas.length ? `• ${N} no tiene horas en los próximos días.` : f === q.fecha ? `• ${N}: ${horasTxt(vistas)}${horas.length > vistas.length ? " y más" : ""}` : `• ${N} no tiene ${dia(q.fecha)}${franjaTxt}. Lo más próximo, ${dia(f)}: ${horasTxt(vistas)}`);
      if (!horas.length) continue;
      opciones.push({ id: p.id, nombre: p.nombre, duracionMin: p.duracionMin, fecha: f, horas: horas.slice(0, MAX_HORAS_OFRECIDAS) });
      sugeridas.push(...vistas.map((hora) => ({ id: p.id, nombre: p.nombre, duracionMin: p.duracionMin, fecha: f, hora })));
    }
    return { tipo: "respuesta", texto: bloque(`${mayus(dia(q.fecha))}${franjaTxt}:\n${lineas.join("\n")}`, opciones.length > 0 ? conNota("¿Con quién y a qué hora te acomoda?") : `Puedes ver a los demás aquí:\n${general}`), ...(opciones.length ? { oferta: { horaExacta: null, opciones, sugeridas: sugeridas.slice(0, 8) } } : {}) };
  }
  const opcionesDe = (xs: typeof con, f: string) => xs.slice(0, 12).map((x) => ({ id: x.p.id, nombre: x.p.nombre, duracionMin: x.p.duracionMin, fecha: f, horas: x.horas.slice(0, MAX_HORAS_OFRECIDAS) }));
  // Horas concretas para tocar (hora + profesional): quien quiere reservar elige en un paso.
  const ofrecer = (xs: typeof con, f: string, titulo: string, exacta: string | null): ResultadoDisponibilidad => {
    const antes = q.hora === null && LO_ANTES.test(String(texto)) ? Math.min(...xs.flatMap((x) => x.horas).map(minutosDe)) - 1 : null;
    const sugeridas = sugerir(xs, f, q.hora ?? antes);
    // Los demás nombres solo si preguntó quién atiende; si no, alargan el mensaje sin ayudar a elegir.
    const otros = !/\bqui[eé]n(?:es)?\b|\b(?:barberos|profesionales|estilistas)\b/i.test(String(texto)) ? [] : xs.filter((x) => !sugeridas.some((s) => s.id === x.p.id)).slice(0, 10).map((x) => x.p.nombre.trim().split(" ").slice(0, 2).join(" "));
    return { tipo: "respuesta", texto: bloque(`${titulo}\n${filasSugeridas(sugeridas)}`, otros.length > 0 && `También ${otros.length === 1 ? "atiende" : "atienden"}: ${otros.join(", ")}.`, conNota(`${TOCA}\nO reserva tú aquí: ${general}`)), oferta: { horaExacta: exacta, opciones: opcionesDe(xs, f), sugeridas, numeradas: true } };
  };
  if (hh !== null) {
    const exactos = con.filter((x) => x.horas.includes(hh));
    if (exactos.length) return ofrecer(exactos, q.fecha, `Sí, ${dia(q.fecha)} a las *${hh}* tengo:`, hh);
  }
  // Quien está cerrado todo el día (bloqueo manual) o ya no tiene horas por la hora actual no aparece: no devuelve horas libres.
  if (con.length) return ofrecer(con, q.fecha, hh !== null ? `A las ${hh} no hay hora ${dia(q.fecha)}, pero tengo muy cerca:` : `${mayus(dia(q.fecha))}${franjaTxt} tengo estas horas:`, null);
  for (let i = 1; i <= MAX_DIAS_ADELANTE; i++) {
    const f = sumar(q.fecha, i), dia2 = await consultarTodos(revisados, f);
    if (dia2.some(({ r }) => r.fueraDeVentana)) break;
    const siguiente = dia2.map(({ p, r }) => ({ p, horas: horasQ(r, f) })).filter((x) => x.horas.length > 0).sort((a, b) => a.p.carga - b.p.carga);
    if (siguiente.length) return ofrecer(siguiente, f, `${mayus(dia(q.fecha))}${franjaTxt} no hay horas disponibles. Lo más próximo es ${dia(f)}:`, null);
  }
  return { tipo: "respuesta", texto: bloque(`No hay horas disponibles ${dia(q.fecha)} ni en los próximos días.`, `Puedes revisar la agenda aquí:\n${general}`) };
}

/** En Chile "a las 6", "a las 06:00" o "a las 7" suelen ser las 18:00 y las 19:00. Sin am/pm ni "de la mañana/tarde/noche", de 1 a 8 se toma como de la tarde; aquí se le avisa al cliente cómo se entendió. */
export function notaHoraAmbigua(texto: unknown): string | null {
  if (typeof texto !== "string") return null;
  const t = texto.toLowerCase().normalize("NFD").replace(/([aeiou])[\u0300-\u036f]+/g, "$1").normalize("NFC");
  if (/\b(am|pm|a\.m\.|p\.m\.)\b|\b(de la|en la|por la|esta)\s+(manana|mañana|tarde|noche)\b|\bmediodia\b|\b(temprano|madrugada)\b/.test(t)) return null;
  const m = /\b(?:a la|a las|tipo|como a la|como a las|para la|para las|a eso de las|alrededor de las)\s+0?([1-8])(?::([0-5]\d))?\s*(?:hrs|hs|h)?\b(?!\s*(?:de diciembre|de noviembre|de enero))/.exec(t) ?? /\b0([1-8]):([0-5]\d)\b/.exec(t) ?? /\b([1-8]):([0-5]\d)\b/.exec(t);
  if (!m) return null;
  const h = Number(m[1]), min = m[2] ? m[2] : "00";
  return `Ojo: entendí *las ${h}${min !== "00" ? ":" + min : ""}* como las *${h + 12}:${min}* (${h} de la tarde). Si te referías a la mañana, dime.`;
}

export async function responderDisponibilidad(texto: unknown, datos: DatosFaq | null, deps: DependenciasDisponibilidad): Promise<ResultadoDisponibilidad> {
  const r = await responderDisponibilidadBase(texto, datos, deps);
  if (r.tipo !== "respuesta") return r;
  const nota = notaHoraAmbigua(texto);
  // Con una sola persona, sus horas también se pueden tocar (el texto no cambia).
  if (r.oferta && !r.oferta.sugeridas && r.oferta.opciones.length === 1) {
    const o = r.oferta.opciones[0], hs = r.oferta.horaExacta ? [r.oferta.horaExacta, ...o.horas.filter((h) => h !== r.oferta!.horaExacta)] : o.horas;
    const mostradas = repartidas(hs.filter((h) => r.texto.includes(h)), 8);
    const xs = (mostradas.length > 0 ? mostradas : sugerir([{ p: o, horas: o.horas }], o.fecha, null, 6).map((s) => s.hora));
    r.oferta = { ...r.oferta, sugeridas: xs.map((hora) => ({ id: o.id, nombre: o.nombre, duracionMin: o.duracionMin, fecha: o.fecha, hora })) };
  }
  const conServicio = deps.servicio && r.oferta ? { ...r, oferta: { ...r.oferta, servicioId: deps.servicio.id } } : r;
  return nota ? { ...conServicio, texto: `${nota}\n\n${conServicio.texto}` } : conServicio;
}
