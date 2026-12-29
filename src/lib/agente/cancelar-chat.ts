// "Cancelar por favor": si cumple el plazo, el agente cancela la hora él mismo, sin molestar al equipo.
// Solo actúa con un pedido claro; las horas salen del teléfono que escribe (nunca de algo que venga en el texto).
import { normalizar } from "./faq-fija";
import { textoDeFecha } from "./disponibilidad";
import { horaAmPm } from "../hora-ampm";
import { HORAS_MIN_CANCELAR, EMPATIA, AVISO_PLAZO } from "./acciones-cita";

export interface CitaCancelable { id: string; inicio: string; nombre: string; profesional: string; conAbono: boolean }
export interface OperacionesCancelar {
  /** Horas futuras (agendadas o confirmadas) del teléfono que escribe, de la más próxima a la más lejana. */
  citas: () => Promise<CitaCancelable[]>;
  /** false = la cita cambió entre medio y no se tocó. */
  cancelar: (cita: CitaCancelable) => Promise<boolean>;
  /** Hora de HOY que ya comenzó (para quien avisa tarde que no llega). */
  pasadaHoy?: () => Promise<CitaCancelable | null>;
  /** Deja anotado que esta cita se reemplaza (se cancela sola cuando quede la nueva). false = faltan datos para hacerlo solo. */
  prepararCambio?: (cita: CitaCancelable) => Promise<boolean>;
}
export interface RespuestaCancelar { texto: string; avisar?: string }

const SALUDO = "(?:(?:hola|buenas|buenos dias|buenas tardes|buenas noches|amigo|oye|disculpa|porfa|por favor) )*";
const PEDIDO = new RegExp(`^${SALUDO}(?:(?:quiero|deseo|necesito|quisiera|me gustaria) )?(?:(?:q|que) )?(?:me )?(?:canceles|cancele|anules|anule|cancelar|cancela|cancelen|cancelame|anular|anula|anulen)(?: (?:mi|la|esa|una))?(?: (?:hora|cita|reserva))?(?: ([1-9]))?(?: (?:de|del|para el|el)(?: dia)? (hoy|manana|lunes|martes|miercoles|jueves|viernes|sabado|domingo))?(?: que (?:habia |tenia |tengo )?(?:agendad[oa]|agendada|agende|reservad[oa]|reserve))?(?: (?:por favor|porfa|porfavor|plis|amigo|gracias|muchas gracias))*$`);
/** Aviso firme cuando cancela con menos plazo: la hora se libera igual, pero queda advertido. */
export const ADVERTENCIA_TARDE = `⚠️ *Importante:* avisaste con menos de ${HORAS_MIN_CANCELAR} horas y ese espacio es muy difícil de ofrecer a otra persona. Si vuelve a repetirse, *tu agenda podría quedar bloqueada*. Las cancelaciones se hacen con al menos ${HORAS_MIN_CANCELAR} horas de anticipación.`;
async function cancelarTarde(cita: CitaCancelable, hoy: string, ops: OperacionesCancelar): Promise<RespuestaCancelar> {
  if (cita.conAbono || !(await ops.cancelar(cita))) return { texto: `${EMPATIA}\n\nTu hora es ${describir(cita, hoy)}; ya le aviso al equipo para que la revise.\n\n${AVISO_PLAZO}`, avisar: "quiere cancelar fuera de plazo" };
  return { texto: `${EMPATIA}\n\nCancelé tu hora ${describir(cita, hoy)}.\n\n${ADVERTENCIA_TARDE}` };
}
const limpio = (t: string) => normalizar(t).replace(/[!¡.,;:]+/g, " ").replace(/\s+/g, " ").trim();

/** null = no es un pedido claro de cancelar. `numero` = cuál de la lista ("cancelar 2"). */
export function pideCancelar(texto: string): { numero: number | null; dia?: string } | null {
  if (typeof texto !== "string" || texto.length > 120 || /[?¿]/.test(texto)) return null;
  const m = PEDIDO.exec(limpio(texto));
  return m ? { numero: m[1] ? Number(m[1]) : null, ...(m[2] ? { dia: m[2] } : {}) } : null;
}

const describir = (c: CitaCancelable, hoy: string) => `${textoDeFecha(c.inicio.slice(0, 10), hoy)} a las *${horaAmPm(c.inicio.slice(11, 16))}* con *${c.profesional}*`;
/** Ambas son horas de pared chilenas ("2026-12-05T06:00"). */
const faltanHoras = (inicio: string, ahoraPared: string) => (Date.parse(`${inicio.slice(0, 16)}:00Z`) - Date.parse(`${ahoraPared.slice(0, 16)}:00Z`)) / 3600000;

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const esDelDia = (inicio: string, dia: string, hoy: string) => {
  const fecha = inicio.slice(0, 10);
  if (dia === "hoy") return fecha === hoy;
  if (dia === "manana") return Date.parse(`${fecha}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`) === 86400000;
  return DIAS[new Date(`${fecha}T00:00:00Z`).getUTCDay()] === dia;
};

export async function cancelarPorChat(numero: number | null, ahoraPared: string, ops: OperacionesCancelar, dia?: string): Promise<RespuestaCancelar> {
  const hoy = ahoraPared.slice(0, 10), todas = (await ops.citas()).slice(0, 6);
  // Si nombra un día, solo se cancela una hora de ese día.
  const citas = dia ? todas.filter((c) => esDelDia(c.inicio, dia, hoy)) : todas;
  if (dia && !citas.length && todas.length) return { texto: `No veo una hora tuya para ese día. Tienes:\n\n${todas.map((c, i) => `${i + 1}. ${describir(c, hoy)}`).join("\n")}\n\nSi quieres cancelar alguna, responde por ejemplo *cancelar 1*.` };
  if (!citas.length) return { texto: "No veo una hora próxima con tu número 🤔 Si la reservaste con otro, envíame tu *código de reserva* y el equipo la revisa.", avisar: "quiere cancelar y no encuentro su hora" };
  const cita = citas.length === 1 ? citas[0] : numero ? citas[numero - 1] : undefined;
  if (!cita) return { texto: `¿Cuál quieres cancelar?\n\n${citas.map((c, i) => `${i + 1}. ${describir(c, hoy)}${c.nombre ? ` (${c.nombre})` : ""}`).join("\n")}\n\nResponde, por ejemplo: *cancelar 1*` };
  if (faltanHoras(cita.inicio, ahoraPared) < HORAS_MIN_CANCELAR) return cancelarTarde(cita, hoy, ops);
  if (cita.conAbono) return { texto: `Tu hora ${describir(cita, hoy)} tiene un abono, así que la revisa una persona. Le aviso al equipo y te responde por aquí.`, avisar: "quiere cancelar una hora con abono" };
  if (!(await ops.cancelar(cita))) return { texto: "No pude cancelarla en este momento. Le aviso al equipo para que la revise.", avisar: "quiere cancelar y no se pudo" };
  return { texto: `Listo ✅ Cancelé tu hora ${describir(cita, hoy)}.\n\nCuando quieras volver, escríbeme *reservar*.` };
}

/** "No podré asistir": si su única hora aún se puede cancelar, se le ofrece (sin molestar al equipo); si ya pasó el plazo, se le
 *  explica y se avisa. null = que siga el aviso de siempre. */
export async function ofrecerCancelar(ahoraPared: string, ops: OperacionesCancelar): Promise<RespuestaCancelar | null> {
  const c = await ops.citas();
  // Avisa cuando su hora de hoy ya pasó: igual se le reconoce y se le recuerda el plazo.
  const pasada = c.length === 0 ? await ops.pasadaHoy?.() : null;
  if (pasada) return { texto: `${EMPATIA}\n\nGracias por avisarnos. Tu hora era ${describir(pasada, ahoraPared.slice(0, 10))}; ya le aviso al equipo.\n\n${AVISO_PLAZO}`, avisar: "avisó que no llega cuando su hora ya había pasado" };
  if (c.length !== 1 || c[0].conAbono) return null;
  const hora = describir(c[0], ahoraPared.slice(0, 10));
  if (faltanHoras(c[0].inicio, ahoraPared) < HORAS_MIN_CANCELAR) return cancelarTarde(c[0], ahoraPared.slice(0, 10), ops);
  return { texto: `Gracias por avisarnos 🙌 Tienes hora ${hora}.\n\nSi quieres que la cancele, responde *cancelar*.` };
}

/** Cuando quien entendió que quiere cancelar fue la IA: nunca se cancela en este paso, siempre se muestra la hora y se espera su «cancelar». */
export async function proponerCancelar(ahoraPared: string, ops: OperacionesCancelar): Promise<RespuestaCancelar> {
  const c = await ops.citas(), hoy = ahoraPared.slice(0, 10);
  if (c.length === 1) return { texto: `Tienes hora ${describir(c[0], hoy)}.\n\nSi quieres que la cancele, responde *cancelar*. Si prefieres moverla, responde *cambiar mi hora*.` };
  if (c.length === 0) { const r = await ofrecerCancelar(ahoraPared, ops); if (r) return r; }
  return cancelarPorChat(null, ahoraPared, ops);
}

// Cambiar la hora escribiéndolo. No es destructivo: la anterior se cancela recién cuando la nueva queda creada.
const CAMBIO = /\b(?:cambiar|cambio|cambiarme|mover|moverla|modificar|reagendar|reprogramar|postergar)\b(?: (?:mi|la|de|una|el dia de (?:mi|la)))? (?:hora|cita|reserva)\b|\b(?:reagendar|reagendarme|reprogramar)\b/;
const NO_CAMBIO = /\bya\b|\bno (?:quiero|necesito|voy a) (?:cambiar|reagendar|modificar|mover|reprogramar)\b|\b(?:precio|cuesta|cobran|abono)\b/;
export function pideCambiar(texto: string): { numero: number | null } | null {
  if (typeof texto !== "string" || texto.length > 200) return null;
  const t = limpio(texto).replace(/[¿?]/g, " ").replace(/\s+/g, " ").trim();
  if (NO_CAMBIO.test(t) || !CAMBIO.test(t)) return null;
  const n = /^(?:cambiar|reagendar|modificar) ([1-9])$|\b(?:hora|cita|reserva) ([1-9])$/.exec(t);
  return { numero: n ? Number(n[1] ?? n[2]) : null };
}

export async function cambiarPorChat(numero: number | null, ahoraPared: string, ops: OperacionesCancelar): Promise<RespuestaCancelar> {
  const citas = (await ops.citas()).slice(0, 6), hoy = ahoraPared.slice(0, 10);
  if (!citas.length) return { texto: "No veo una hora próxima con tu número 🤔 Si quieres una nueva, dime qué día y hora prefieres. Si la reservaste con otro número, envíame tu *código de reserva* y el equipo la revisa.", avisar: "quiere cambiar su hora y no la encuentro" };
  const cita = citas.length === 1 ? citas[0] : numero ? citas[numero - 1] : undefined;
  if (!cita) return { texto: `¿Cuál quieres cambiar?\n\n${citas.map((c, i) => `${i + 1}. ${describir(c, hoy)}${c.nombre ? ` (${c.nombre})` : ""}`).join("\n")}\n\nResponde, por ejemplo: *cambiar 1*` };
  if (faltanHoras(cita.inicio, ahoraPared) < HORAS_MIN_CANCELAR) return { texto: `${EMPATIA}\n\nTu hora es ${describir(cita, hoy)} y, como faltan menos de ${HORAS_MIN_CANCELAR} horas, no puedo cambiarla desde aquí. Ya le aviso al equipo para que lo revise.\n\n${AVISO_PLAZO}`, avisar: "quiere cambiar su hora fuera de plazo" };
  if (cita.conAbono) return { texto: `Tu hora ${describir(cita, hoy)} tiene un abono, así que el cambio lo revisa una persona. Le aviso al equipo y te responde por aquí.`, avisar: "quiere cambiar una hora con abono" };
  if (!ops.prepararCambio || !(await ops.prepararCambio(cita))) return { texto: `Tu hora es ${describir(cita, hoy)}. Para cambiarla le aviso al equipo y te responden por aquí.`, avisar: "quiere cambiar su hora y faltan datos para hacerlo solo" };
  return { texto: `Claro, te ayudo a cambiarla 🙌 Hoy tienes ${describir(cita, hoy)}.\n\nDime qué día y hora prefieres, y con quién (por ejemplo: «mañana a las 5 con Javier»). Apenas quede la nueva, cancelo la anterior.` };
}
