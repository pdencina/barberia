// "Cancelar por favor": si cumple el plazo, el agente cancela la hora él mismo, sin molestar al equipo.
// Solo actúa con un pedido claro; las horas salen del teléfono que escribe (nunca de algo que venga en el texto).
import { normalizar } from "./faq-fija";
import { textoDeFecha } from "./disponibilidad";
import { horaAmPm } from "../hora-ampm";
import { HORAS_MIN_CANCELAR } from "./acciones-cita";

export interface CitaCancelable { id: string; inicio: string; nombre: string; profesional: string; conAbono: boolean }
export interface OperacionesCancelar {
  /** Horas futuras (agendadas o confirmadas) del teléfono que escribe, de la más próxima a la más lejana. */
  citas: () => Promise<CitaCancelable[]>;
  /** false = la cita cambió entre medio y no se tocó. */
  cancelar: (cita: CitaCancelable) => Promise<boolean>;
}
export interface RespuestaCancelar { texto: string; avisar?: string }

const SALUDO = "(?:(?:hola|buenas|buenos dias|buenas tardes|buenas noches|amigo|oye|disculpa|porfa|por favor) )*";
const PEDIDO = new RegExp(`^${SALUDO}(?:(?:quiero|deseo|necesito|quisiera|me gustaria) )?(?:cancelar|cancela|cancelen|cancelame|anular|anula|anulen)(?: (?:mi|la|esa|una))?(?: (?:hora|cita|reserva))?(?: ([1-9]))?(?: (?:de hoy|de manana|por favor|porfa|porfavor|plis|amigo|gracias|muchas gracias))*$`);
const limpio = (t: string) => normalizar(t).replace(/[!¡.,;:]+/g, " ").replace(/\s+/g, " ").trim();

/** null = no es un pedido claro de cancelar. `numero` = cuál de la lista ("cancelar 2"). */
export function pideCancelar(texto: string): { numero: number | null } | null {
  if (typeof texto !== "string" || texto.length > 120 || /[?¿]/.test(texto)) return null;
  const m = PEDIDO.exec(limpio(texto));
  return m ? { numero: m[1] ? Number(m[1]) : null } : null;
}

const describir = (c: CitaCancelable, hoy: string) => `${textoDeFecha(c.inicio.slice(0, 10), hoy)} a las *${horaAmPm(c.inicio.slice(11, 16))}* con *${c.profesional}*`;
/** Ambas son horas de pared chilenas ("2026-12-05T06:00"). */
const faltanHoras = (inicio: string, ahoraPared: string) => (Date.parse(`${inicio.slice(0, 16)}:00Z`) - Date.parse(`${ahoraPared.slice(0, 16)}:00Z`)) / 3600000;

export async function cancelarPorChat(numero: number | null, ahoraPared: string, ops: OperacionesCancelar): Promise<RespuestaCancelar> {
  const citas = (await ops.citas()).slice(0, 6), hoy = ahoraPared.slice(0, 10);
  if (!citas.length) return { texto: "No veo una hora próxima con tu número 🤔 Si la reservaste con otro, envíame tu *código de reserva* y el equipo la revisa.", avisar: "quiere cancelar y no encuentro su hora" };
  const cita = citas.length === 1 ? citas[0] : numero ? citas[numero - 1] : undefined;
  if (!cita) return { texto: `¿Cuál quieres cancelar?\n\n${citas.map((c, i) => `${i + 1}. ${describir(c, hoy)}${c.nombre ? ` (${c.nombre})` : ""}`).join("\n")}\n\nResponde, por ejemplo: *cancelar 1*` };
  if (faltanHoras(cita.inicio, ahoraPared) < HORAS_MIN_CANCELAR) return { texto: `Tu hora es ${describir(cita, hoy)} y faltan menos de ${HORAS_MIN_CANCELAR} horas, así que ya no se puede cancelar por este medio. Le aviso al equipo; si no asistes se marcará como inasistencia según nuestras políticas.`, avisar: "quiere cancelar fuera de plazo" };
  if (cita.conAbono) return { texto: `Tu hora ${describir(cita, hoy)} tiene un abono, así que la revisa una persona. Le aviso al equipo y te responde por aquí.`, avisar: "quiere cancelar una hora con abono" };
  if (!(await ops.cancelar(cita))) return { texto: "No pude cancelarla en este momento. Le aviso al equipo para que la revise.", avisar: "quiere cancelar y no se pudo" };
  return { texto: `Listo ✅ Cancelé tu hora ${describir(cita, hoy)}.\n\nCuando quieras volver, escríbeme *reservar*.` };
}

/** "No podré asistir": si su única hora aún se puede cancelar, se le ofrece (sin molestar al equipo). null = que siga el aviso de siempre. */
export async function ofrecerCancelar(ahoraPared: string, ops: OperacionesCancelar): Promise<string | null> {
  const c = await ops.citas();
  if (c.length !== 1 || c[0].conAbono || faltanHoras(c[0].inicio, ahoraPared) < HORAS_MIN_CANCELAR) return null;
  return `Gracias por avisarnos 🙌 Tienes hora ${describir(c[0], ahoraPared.slice(0, 10))}.\n\nSi quieres que la cancele, responde *cancelar*.`;
}
