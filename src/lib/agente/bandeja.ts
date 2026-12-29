// Bandeja de Mensajes: de qué se trata cada conversación, qué botones recibió y tocó el cliente, y qué se muestra en cada filtro. Puro, sin red.
import { enConversacionDeCurso, quiereInscribirse, senalCurso } from "./curso";
import { estaAfuera, tipoDeAviso } from "./aviso-cliente";

export interface MensajeBandeja { direccion: "entrante" | "saliente"; tipo: string; texto: string; created_at: string }
export type TemaChat = "curso" | "cita" | null;
export interface Clasificada { tema: TemaChat; /** Solo recibió o respondió confirmaciones: nada que leer. */ soloConfirmacion: boolean; /** Quiere inscribirse o pagar el curso. */ caliente: boolean }

const DE_RECORDATORIO = /^(?:confirmo mi cita|cancelo mi cita|modificar mi cita|confirmo|s[ií])$/i;
const HABLA_DE_CITA = /\b(?:hora|horas|cita|reserv\w*|agend\w*|corte|cortar\w*|barba|cejas|cancel\w*|cambiar|atrasad\w*|atraso|disponible)\b/i;
/** `mensajes` en cualquier orden. `tieneCurso`: solo el negocio que vende cursos ve esa etiqueta. */
export function clasificar(mensajes: readonly MensajeBandeja[], tieneCurso: boolean): Clasificada {
  const orden = [...mensajes].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const entrantes = orden.filter((m) => m.direccion === "entrante"), textos = entrantes.map((m) => m.texto);
  const escribio = entrantes.some((m) => !(m.tipo === "boton" && DE_RECORDATORIO.test(m.texto.trim())));
  const contesto = orden.some((m) => m.direccion === "saliente" && /^\[(?:manual|tel[eé]fono)\]/i.test(m.texto));
  const curso = tieneCurso && enConversacionDeCurso(textos);
  return {
    tema: curso ? "curso" : textos.some((t) => !DE_RECORDATORIO.test(t.trim()) && (HABLA_DE_CITA.test(t) || estaAfuera(t) || tipoDeAviso(t) !== null || (tieneCurso && senalCurso(t) === "barberia"))) ? "cita" : null,
    soloConfirmacion: !escribio && !contesto,
    caliente: curso && textos.slice(-6).some((t) => quiereInscribirse(t) || /transferir el abono|abono del curso/i.test(t)),
  };
}

/** Opciones que recibió el cliente en un mensaje ("1. Ver mi hora"), para mostrarlas como botones. */
export function opcionesEnviadas(m: Pick<MensajeBandeja, "direccion" | "tipo" | "texto">): { cuerpo: string; opciones: string[] } | null {
  if (m.direccion !== "saliente" || m.tipo !== "lista") return null;
  const opciones = Array.from(m.texto.matchAll(/^\d{1,2}\. (.+)$/gm)).map((x) => x[1].replace(/\*/g, "").trim());
  if (!opciones.length) return null;
  const cuerpo = m.texto.replace(/^\d{1,2}\. .+$\n?/gm, "").replace(/Responde con el número o escríbelo con tus palabras\.|Toca una opción o escríbeme el número\.|O reserva tú aquí: \S+/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return { cuerpo, opciones };
}
/** "2" no dice nada: qué decía la opción que tocó, según el último mensaje con opciones. */
export function textoTocado(mensajes: readonly Pick<MensajeBandeja, "direccion" | "tipo" | "texto">[], i: number): string {
  const m = mensajes[i], n = /^\s*(\d{1,2})\s*[.)]?\s*$/.exec(m.texto);
  if (!n || m.direccion !== "entrante") return m.texto;
  for (let j = i - 1; j >= 0 && j >= i - 6; j--) { const o = opcionesEnviadas(mensajes[j]); if (o) return o.opciones[Number(n[1]) - 1] ?? m.texto; }
  return m.texto;
}

export type FiltroBandeja = "conversaciones" | "persona" | "curso" | "cita" | "confirmaciones" | "todas";
export interface ConvBandeja { etiquetas?: string[]; tema?: TemaChat; soloConfirmacion?: boolean }
export const espera = (c: ConvBandeja) => !!c.etiquetas?.includes("persona");
export function pasaFiltro(c: ConvBandeja, f: FiltroBandeja): boolean {
  if (f === "todas") return true;
  if (f === "persona") return espera(c);
  if (f === "confirmaciones") return !!c.soloConfirmacion && !espera(c);
  if (f === "curso" || f === "cita") return c.tema === f && (!c.soloConfirmacion || espera(c));
  return !c.soloConfirmacion || espera(c); // quien espera a una persona nunca se esconde
}
