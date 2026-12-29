// Entiende pedidos de hora dichos con palabras propias («necesito un corte para mañana», «corte y barba hoy en la tarde», «después de las 6», «y Pablo o Enzo?»)
// y los convierte en una búsqueda de horas reales, sin gastar IA. Es estricto a propósito: si el mensaje trae UNA palabra que no conoce, devuelve null
// y sigue el camino de siempre (la IA o una persona). Los servicios y nombres salen del catálogo de cada negocio.
import { normalizar, type DatosFaq } from "./faq-fija";
import { hhmm, textoDeFecha, type Oferta, type Sugerida } from "./disponibilidad";
import { horaAmPm } from "../hora-ampm";
import { servicioPedido } from "./servicio-profesional";

export interface Rango { desde?: number; hasta?: number; /** Cómo se le dice a la persona: "después de las 06:00 PM". */ texto: string }
export interface PedidoHora { consulta: string; servicioId?: string; ids?: string[]; /** Nombró a esas personas; si no, se dedujo de lo que venían hablando. */ nombro?: boolean; rango?: Rango; /** Pide ver todas las horas de esa persona. */ todas?: boolean }
/** Con 3 horas sugeridas quedan 2 a la vista (el tercer botón es «Otro día u hora»): no se muestra la de quien tiene más citas; si van iguales, la última. */
export const horasALaVista = (o: Pick<Oferta, "sugeridas" | "completa">): Sugerida[] => {
  const xs = (o.sugeridas ?? []).slice(0, 8);
  if (xs.length !== 3 || o.completa) return xs;
  const mas = Math.max(...xs.map((s) => s.carga ?? 0)), sale = xs.filter((s) => (s.carga ?? 0) === mas).pop();
  return xs.filter((s) => s !== sale);
};

const plano = (t: string) => normalizar(t).replace(/ñ/g, "n").replace(/\+/g, " y ").replace(/[^a-z0-9: ]+/g, " ").replace(/\s+/g, " ").trim();
const SALUDO = /^(?:(?:hola+|holi|ola|buenos dias|buen dia|buenas tardes|buenas noches|buenas|que tal|como estas?|disculpa|oye|amigo|bro|hermano|rey) )+/;
const CORTESIA = / (?:por favor|porfa|porfavor|porfis|gracias|plis|amigo|bro|hermano|rey)$/;
const RELLENO = new Set("quiero kiero quisiera queria necesito busco me te se gustaria interesa puedo podria pueden puede podran podra sera seria posible tienes tienen tiene hay habra queda quedan alguna algun algo una un unas unos con para el la los las lo de del en a al por que k q y o osea sea entonces mejor pero mas si ya hora horas horario horarios cupo cupos turno turnos cita citas disponible disponibles disponibilidad libre libres agendar agendarme agendo reservar reservarme reservo reserva pedir tomar sacar atender atenderme atiendan ir pasar hacer hacerme hago ver saber cuales".split(" "));
const CORTE = new Set("corte cortes cortarme cortar cortarse cortarle cortarnos pelo cabello barba cejas ceja sesion atencion".split(" "));
const PARIENTE = /\b(?:para|a) (?:mi|un|una|otra) (?:hij[oa]|herman[oa]|papa|mama|pareja|polol[oa]|espos[oa]|marido|senora|amig[oa]|sobrin[oa]|prim[oa]|niet[oa]|persona)\b/;
const PIDE = /\b(?:hora|horas|horario|horarios|cupos?|turnos?|citas?|disponib\w+|libres?|agend\w+|reserv\w+|atend\w+|atiend\w+)\b/;

const MES = "(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)";
const CUANDO: RegExp[] = [
  /\b(?:pasado manana|hoy dia|hoy|manana(?= (?:temprano|en|por|a|al|tipo|despues|antes|$)|$)|manana)\b/,
  /\b(?:este |proximo |el )?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/,
  new RegExp(`\\b(?:el )?\\d{1,2} de ${MES}\\b`),
];
const FRANJA = /\b(?:en|por|de) la (?:manana|tarde|noche)\b|\btemprano\b/;
const HORA = /\b(?:a|tipo|como a|cerca de) las? \d{1,2}(?::\d{2})?(?: y media)?(?: ?(?:am|pm|hrs))?\b/;
const LIMITE = /\b(despues|pasad[oa]s?|a partir|desde|antes) (?:de )?las? (\d{1,2})(?::(\d{2}))?( y media)? ?(am|pm|hrs)?( de la (?:manana|tarde|noche))?\b/;
const RELATIVO = /\b(?:mas (tarde|temprano))\b/;

const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
/** «Después de las 6» (sin am/pm, de 1 a 8 es de tarde, igual que en el resto del agente). */
function leerLimite(m: RegExpExecArray, deManana: boolean): Rango | null {
  let h = Number(m[2]); const mm = m[3] ? Number(m[3]) : m[4] ? 30 : 0;
  if (h > 23 || mm > 59) return null;
  const am = m[5] === "am" || /manana/.test(m[6] ?? "") || (deManana && !m[5] && !m[6]), pm = m[5] === "pm" || /tarde|noche/.test(m[6] ?? "");
  if (h < 12 && (pm || (!am && h >= 1 && h <= 8))) h += 12;
  const t = h * 60 + mm, dicho = horaAmPm(hhmm(t));
  return m[1] === "antes" ? { hasta: t - 1, texto: `antes de las ${dicho}` } : { desde: t, texto: `desde las ${dicho}` };
}
export const pideOtroRango = (texto: string) => { const t = plano(texto); return LIMITE.test(t) || RELATIVO.test(t); };

const toksServicio = (n: string) => plano(n).split(" ").filter((w) => w.length >= 3 && !["simple", "cabello", "pelo", "solo", "con", "una", "las", "los"].includes(w)).map((w) => w.replace(/^cortes$/, "corte").replace(/^ceja$/, "cejas"));
/** El servicio que tiene exactamente esas palabras («corte y barba» = «Corte + Barba simple»). Repetidos con el mismo nombre cuentan como uno. */
function servicioExacto(palabras: string[], datos: DatosFaq): string | undefined {
  const q = Array.from(new Set(toksServicio(palabras.join(" "))));
  if (q.length < 2) return undefined; // «corte» a secas: se elige al final, con sus precios a la vista
  const c = (datos.servicios ?? []).filter((s) => { if (!s.id || s.interno) return false; const n = toksServicio(s.nombre); return n.length === q.length && q.every((w) => n.includes(w)); });
  return c.length && new Set(c.map((s) => `${plano(s.nombre)}|${s.precio}`)).size === 1 ? c[0].id : undefined;
}

/** Quiénes nombra. [] = a nadie; null = una palabra calza con más de una persona. */
function nombradas(palabras: string[], datos: DatosFaq): { ids: string[]; usadas: Set<string> } | null {
  const ps = (datos.profesionales ?? []).filter((p) => p.id), usadas = new Set<string>(); let ids: string[] = [];
  const de = (w: string) => ps.filter((p) => plano(p.nombre).split(" ").some((x) => x.length >= 3 && x === w)).map((p) => p.id!);
  for (let i = 0; i < palabras.length; i++) {
    let hallados = de(palabras[i]); if (!hallados.length) continue;
    usadas.add(palabras[i]);
    const sig = palabras[i + 1] ? de(palabras[i + 1]) : [], ambos = hallados.filter((x) => sig.includes(x)); // «Javier García»: nombre y apellido son una sola persona
    if (ambos.length) { hallados = ambos; usadas.add(palabras[i + 1]); i++; }
    if (hallados.length !== 1) return null;
    ids.push(hallados[0]);
  }
  ids = Array.from(new Set(ids));
  return { ids, usadas };
}

/** `previo`: las horas que se le acaban de mostrar, si las hay. `buscando`: está cambiando su hora, así que «después de las 6» ya es buscar. */
export function interpretarPedido(texto: unknown, datos: DatosFaq | null, previo: Oferta | null, hoy: string, buscando = false): PedidoHora | null {
  if (typeof texto !== "string" || !datos || texto.length > 160) return null;
  let t = ` ${plano(texto)}`.trim().replace(SALUDO, "").replace(CORTESIA, "");
  if (!t || t.split(" ").length > 18 || servicioPedido(texto, datos)) return null; // color, visos o rizos: ya tienen su camino (quién lo hace, abono)
  const partes: string[] = []; let rango: Rango | undefined;
  const sacar = (re: RegExp) => { const m = re.exec(t); if (m) t = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim(); return m; };
  const pariente = !!sacar(PARIENTE);
  const lim = sacar(LIMITE);
  if (lim) { const r = leerLimite(lim, /manana/.test(t)); if (!r) return null; rango = r; }
  const dia = CUANDO.map((re) => sacar(re)).filter(Boolean)[0]?.[0].replace(/^hoy dia$/, "hoy") ?? null;
  const rel = !rango && previo && previo.opciones.length > 1 && previo.sugeridas?.length ? sacar(RELATIVO) : null;
  if (rel) {
    const vistas = horasALaVista(previo!).map((s) => min(s.hora));
    if (!dia) rango = rel[1] === "tarde" ? { desde: Math.max(...vistas) + 1, texto: "más tarde" } : { hasta: Math.min(...vistas) - 1, texto: "más temprano" };
  }
  const franja = sacar(FRANJA)?.[0] ?? null, hora = sacar(HORA)?.[0] ?? null;
  if (dia) partes.push(dia);
  if (franja && !rango) partes.push(franja === "temprano" ? "en la manana" : franja.replace(/^(?:por|de)/, "en"));
  if (hora) partes.push(hora.replace(/^(?:tipo|como a|cerca de)/, "a").replace(/ y media/, ":30").replace(/ ?hrs/, ""));
  const palabras = t.split(" ").filter(Boolean), n = nombradas(palabras, datos);
  if (!n) return null;
  const deServicio = palabras.filter((w) => CORTE.has(w));
  if (palabras.some((w) => !RELLENO.has(w) && !CORTE.has(w) && !n.usadas.has(w))) return null; // trae algo más: que lo lea quien entiende
  if (/\b(?:tengo|mi|mis)\b/.test(t)) return null;
  const cuando = !!(dia || franja || hora || rango), pide = PIDE.test(t) || pariente || buscando;
  // «¿Qué horario tiene Nicolás?» o «¿Pablo atiende el martes?» tienen su propia respuesta (días que trabaja, próxima hora).
  const soloNombres = n.ids.length > 0 && !deServicio.length && (n.ids.length > 1 ? !!previo || pide : !!previo && !dia && !franja && !/\bhorarios?\b/.test(t));
  // Con horas a la vista, un «a las 5» o «con Pablo a las 5» es elegir una de ellas: lo resuelve la reserva.
  const cerca = !!hora && /\bcerca de las?\b/.test(plano(texto));
  if (previo && hora && !deServicio.length && !dia && !cerca) return null;
  const susHoras = !!previo && previo.opciones.length === 1 && !n.ids.length && !cuando && !deServicio.length && /\b(?:que|cuales) (?:horas?|horarios?)\b/.test(t);
  const vale = (deServicio.length > 0 && (cuando || pariente || n.ids.length > 0)) || (pariente && pide) || (soloNombres && !hora) || ((!!previo || pide) && !!rango) || (!!previo && cerca) || susHoras;
  if (!vale) return null;
  // «¿Y Vicente o Bleiner?» a secas: la consulta de disponibilidad ya muestra las horas de cada quien, con botones.
  if (soloNombres && !rango) return null;
  const ids = n.ids.length ? n.ids : susHoras || (previo && (rango || cerca) && previo.opciones.length === 1) ? [previo!.opciones[0].id] : undefined;
  // Si no dijo otro día, se sigue hablando del que estaba viendo.
  const fecha = !dia && previo?.opciones[0] ? previo.opciones[0].fecha : null;
  if (fecha && fecha !== hoy) partes.unshift(fechaDicha(fecha, hoy));
  const servicioId = servicioExacto(deServicio, datos) ?? previo?.servicioId;
  return { consulta: `tienen horas disponibles ${partes.join(" ")}`.replace(/\bmanana\b/g, "mañana").replace(/\s+/g, " ").trim(), ...(servicioId ? { servicioId } : {}), ...(ids ? { ids } : {}), ...(n.ids.length ? { nombro: true } : {}), ...(rango ? { rango } : {}), ...(susHoras ? { todas: true } : {}) };
}
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const fechaDicha = (f: string, hoy: string) => (textoDeFecha(f, hoy) === "hoy" ? "hoy" : `el ${Number(f.slice(8, 10))} de ${MESES[Number(f.slice(5, 7)) - 1]}`);
export const cabeEnRango = (hora: string, r: Rango) => { const m = min(hora); return (r.desde === undefined || m >= r.desde) && (r.hasta === undefined || m <= r.hasta); };

/** «La segunda», «la última»: posición entre las horas que tiene a la vista (0 = primera). null = no es eso. */
export function posicionElegida(texto: string, aLaVista: number): number | null {
  const m = /^(?:(?:ya|dale|ok|si|mejor|quiero|dame|me quedo con|prefiero) )*(?:la|el|esa)? ?(primera|primero|segunda|segundo|tercera|tercero|ultima|ultimo)(?: (?:opcion|hora|porfa|por favor|porfavor|gracias))*$/.exec(plano(texto));
  if (!m || aLaVista < 1) return null;
  const i = m[1].startsWith("ultim") ? aLaVista - 1 : { p: 0, s: 1, t: 2 }[m[1][0] as "p"]!;
  return i < aLaVista ? i : null;
}
