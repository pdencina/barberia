// Mensajes reales (sin datos de nadie) que el agente antes derivaba al dueño. El panel los repasa con la IA de verdad antes de encenderla.
import type { CitaPropia, ResultadoCerebro } from "./cerebro";
import type { TurnoReciente } from "./ia-respuesta";

export type Esperado = "responder" | "preguntar" | "persona" | "ver_horas" | "cancelar" | "cambiar" | "llego";
export interface CasoPrueba { texto: string; espera: Esperado[]; /** Día (0 = hoy) y hora de su cita simulada. */ cita?: { dias: number; hora: string }; antes?: TurnoReciente[] }
const CONFIRMA: TurnoReciente = { rol: "agente", texto: "Hola, te recordamos tu hora. ¿Confirmas tu asistencia?" };

export const CASOS_PRUEBA: CasoPrueba[] = [
  { texto: "Si voy a asistir", espera: ["responder"], cita: { dias: 1, hora: "10:00" }, antes: [CONFIRMA] },
  { texto: "Confirmo rey", espera: ["responder"], cita: { dias: 1, hora: "10:00" }, antes: [CONFIRMA] },
  { texto: "No si tengo hr ahora a las 9", espera: ["responder"], cita: { dias: 0, hora: "09:00" } },
  { texto: "Holaa, llegó en 8 minutos", espera: ["responder"], cita: { dias: 0, hora: "12:00" } },
  { texto: "Por dónde entramos", espera: ["llego", "responder"], cita: { dias: 0, hora: "12:00" } },
  { texto: "ya estamos aquí abajo", espera: ["llego"], cita: { dias: 0, hora: "12:00" } },
  { texto: "Cuantos cupos quedan para mañana", espera: ["ver_horas"] },
  { texto: "se podrá mañana tipo 5?", espera: ["ver_horas"], antes: [{ rol: "cliente", texto: "Hola, quiero un corte" }, { rol: "agente", texto: "¿Qué día y hora prefieres?" }] },
  { texto: "Ok pero cancelo la de mañana porfi", espera: ["cancelar"], cita: { dias: 1, hora: "10:00" } },
  { texto: "esque no llego estoy en otra parte de santiago", espera: ["cancelar", "cambiar"], cita: { dias: 0, hora: "20:00" } },
  { texto: "O mejor voy pidiendo otra hora, sorry", espera: ["cambiar", "ver_horas"], cita: { dias: 1, hora: "10:00" } },
  { texto: "podré adelantar mi hora a las 14?", espera: ["cambiar"], cita: { dias: 1, hora: "17:00" } },
  { texto: "no gracias ya agendé mi hora", espera: ["responder"], cita: { dias: 2, hora: "11:00" } },
  { texto: "hola qeria preguntar x el curso", espera: ["responder"] },
  { texto: "lo que si me confundi la pedi por un amigo", espera: ["preguntar", "responder", "cambiar"], cita: { dias: 1, hora: "10:00" } },
  { texto: "transferí por error dos veces, me pueden devolver la plata?", espera: ["persona"] },
];

export const etiquetaDe = (r: ResultadoCerebro | null): Esperado | "sin_respuesta" => (r === null ? "sin_respuesta" : r.tipo === "accion" ? r.accion : r.tipo);
export const citaSimulada = (c: { hora: string }, fecha: string, profesional: string): CitaPropia => ({ profesional, fecha, hora: c.hora, servicio: "Corte de cabello" });
