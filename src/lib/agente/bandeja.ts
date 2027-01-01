// Bandeja de Mensajes: de qué se trata cada conversación, qué botones recibió y tocó el cliente, y qué se muestra en cada filtro. Puro, sin red.
import { enConversacionDeCurso, quiereInscribirse, senalCurso } from "./curso";
import { esCierreConversacion } from "./menu";
import { estaAfuera, tipoDeAviso } from "./aviso-cliente";

export interface MensajeBandeja { direccion: "entrante" | "saliente"; tipo: string; texto: string; created_at: string }
export type TemaChat = "curso" | "cita" | null;
export interface Clasificada { tema: TemaChat; /** Solo recibió o respondió confirmaciones: nada que leer. */ soloConfirmacion: boolean; /** Quiere inscribirse o pagar el curso. */ caliente: boolean; /** Preguntó por el curso, el agente contestó y no siguió ni le escribió nadie: hora de su último mensaje. */ retomar: string | null }

const DE_RECORDATORIO = /^(?:confirmo mi cita|cancelo mi cita|modificar mi cita|confirmo|s[ií])$/i;
const HABLA_DE_CITA = /\b(?:hora|horas|cita|reserv\w*|agend\w*|corte|cortar\w*|barba|cejas|cancel\w*|cambiar|atrasad\w*|atraso|disponible)\b/i;
/** `mensajes` en cualquier orden. `tieneCurso`: solo el negocio que vende cursos ve esa etiqueta. */
export function clasificar(mensajes: readonly MensajeBandeja[], tieneCurso: boolean): Clasificada {
  const orden = [...mensajes].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const entrantes = orden.filter((m) => m.direccion === "entrante"), textos = entrantes.map((m) => m.texto);
  const escribio = entrantes.some((m) => !(m.tipo === "boton" && DE_RECORDATORIO.test(m.texto.trim())));
  const contesto = orden.some((m) => m.direccion === "saliente" && /^\[(?:manual|tel[eé]fono)\]/i.test(m.texto));
  const curso = tieneCurso && enConversacionDeCurso(textos);
  const ultimo = entrantes[entrantes.length - 1], despues = ultimo ? orden.filter((m) => m.direccion === "saliente" && m.created_at > ultimo.created_at) : [];
  const loVioAlguien = despues.some((m) => /^\[(?:manual|tel[eé]fono)\]/i.test(m.texto)), seDespidio = !!ultimo && (esCierreConversacion(ultimo.texto) || /^no,? gracias|\bno me interesa\b/i.test(ultimo.texto));
  return {
    retomar: curso && despues.length > 0 && !loVioAlguien && !seDespidio ? ultimo.created_at : null,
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

export type FiltroBandeja = "conversaciones" | "persona" | "curso" | "cita" | "publicidad" | "confirmaciones" | "todas";
export interface ConvBandeja { etiquetas?: string[]; tema?: TemaChat; soloConfirmacion?: boolean; publicidad?: Publicidad | null }
export const espera = (c: ConvBandeja) => !!c.etiquetas?.includes("persona");
export function pasaFiltro(c: ConvBandeja, f: FiltroBandeja): boolean {
  if (f === "todas") return true;
  if (f === "persona") return espera(c);
  if (f === "publicidad") return !!c.publicidad;
  if (f === "confirmaciones") return !!c.soloConfirmacion && !espera(c);
  if (f === "curso" || f === "cita") return c.tema === f && (!c.soloConfirmacion || espera(c));
  return !c.soloConfirmacion || espera(c); // quien espera a una persona nunca se esconde
}

/** Por qué anuncio o publicación de Meta llegó la persona: el último, si llegó por varios. */
export interface Publicidad { clave: string; nombre: string; tipo: "anuncio" | "publicacion"; llegada: string }
export function publicidadPorTelefono(filas: readonly { telefono: string | null; anuncio_id?: string | null; titular?: string | null; tipo: string; llegada: string }[]): Map<string, Publicidad> {
  const m = new Map<string, Publicidad>();
  for (const f of filas) {
    const tel = (f.telefono ?? "").replace(/\D/g, "");
    if (!tel || (f.tipo !== "ad" && f.tipo !== "post")) continue; // los recordatorios de reserva se miden en la misma tabla, pero no son publicidad
    const ya = m.get(tel); if (ya && Date.parse(ya.llegada) >= Date.parse(f.llegada)) continue;
    const tipo = f.tipo === "ad" ? "anuncio" as const : "publicacion" as const;
    m.set(tel, { clave: f.anuncio_id || `t:${f.titular ?? ""}`, nombre: f.titular?.trim() || (tipo === "anuncio" ? "Anuncio sin título" : "Publicación sin título"), tipo, llegada: f.llegada });
  }
  return m;
}

export interface ConvOrden extends ConvBandeja { retomar?: string | null; caliente?: boolean; espera?: { desde: string; urgente: boolean } | null; ultimo: { created_at: string } }
const DIA = 86400000;
/** Del curso, sin seguir: horas que quedan para escribirle desde aquí (WhatsApp corta a las 24). 0 = ya pasó. null = no corresponde, o escribió hace menos de una hora. */
export function horasParaRetomar(c: Pick<ConvOrden, "retomar" | "etiquetas">, ahora = Date.now()): number | null {
  if (!c.retomar || espera(c)) return null;
  const pasado = ahora - Date.parse(c.retomar); if (pasado < 3600000) return null;
  return pasado >= DIA ? 0 : Math.max(1, Math.floor((DIA - pasado) / 3600000));
}
/** Primero quien espera a una persona (urgente, quiere su cupo, vino por publicidad, el resto; de más a menos espera). Después quien preguntó por el curso y no siguió, si aún se le puede escribir (primero al que le queda menos tiempo). Luego quien vino por publicidad y escribió hoy. Al final, lo más reciente. */
export function ordenarBandeja<T extends ConvOrden>(l: readonly T[], ahora = Date.now()): T[] {
  const nivel = (c: T) => (espera(c) ? (c.espera?.urgente ? 0 : c.caliente ? 1 : c.publicidad ? 2 : 3) : (horasParaRetomar(c, ahora) ?? 0) > 0 ? 4 : c.publicidad && ahora - Date.parse(c.ultimo.created_at) < DIA ? 5 : 6);
  return [...l].sort((a, b) => nivel(a) - nivel(b) || (nivel(a) < 4 ? (a.espera?.desde ?? "").localeCompare(b.espera?.desde ?? "") : nivel(a) === 4 ? Date.parse(a.retomar!) - Date.parse(b.retomar!) : Date.parse(b.ultimo.created_at) - Date.parse(a.ultimo.created_at)));
}
export type OrdenBandeja = "prioridad" | "nuevos" | "antiguos";
export const ORDENES: { clave: OrdenBandeja; titulo: string }[] = [{ clave: "prioridad", titulo: "Los que necesitan ayuda primero" }, { clave: "nuevos", titulo: "Más nuevos primero" }, { clave: "antiguos", titulo: "Más antiguos primero" }];
/** Orden elegido a mano en Mensajes. «prioridad» es el de siempre; los otros dos van solo por la hora del último mensaje. */
export function ordenarPor<T extends ConvOrden>(l: readonly T[], orden: OrdenBandeja, ahora = Date.now()): T[] {
  if (orden === "prioridad") return ordenarBandeja(l, ahora);
  const s = orden === "nuevos" ? 1 : -1;
  return [...l].sort((a, b) => s * (Date.parse(b.ultimo.created_at) - Date.parse(a.ultimo.created_at)));
}

export type EstadoBandeja = "todos" | "ayuda" | "sin_ayuda" | "sin_respuesta" | "ventana" | "cupo";
export const ESTADOS: { clave: EstadoBandeja; titulo: string }[] = [
  { clave: "todos", titulo: "Todos" }, { clave: "ayuda", titulo: "Necesitan tu ayuda" }, { clave: "sin_ayuda", titulo: "No necesitan ayuda" }, { clave: "sin_respuesta", titulo: "Sin respuesta" }, { clave: "ventana", titulo: "Puedes escribirles (24 h)" }, { clave: "cupo", titulo: "Quieren su cupo" },
];
export function pasaEstado(c: ConvBandeja & { caliente?: boolean; ultimoCliente?: string | null; ultimo: { direccion: "entrante" | "saliente" } }, e: EstadoBandeja, ahora = Date.now()): boolean {
  if (e === "ayuda") return espera(c);
  if (e === "sin_ayuda") return !espera(c);
  if (e === "sin_respuesta") return c.ultimo.direccion === "entrante"; // el cliente habló al final y nadie le contestó
  if (e === "ventana") return !!c.ultimoCliente && ahora - Date.parse(c.ultimoCliente) < DIA;
  if (e === "cupo") return !!c.caliente;
  return true;
}

/** Las personas de cada anuncio juntas; primero el anuncio con el mensaje más reciente. */
export function agruparPorAnuncio<T extends ConvOrden>(l: readonly T[], ahora = Date.now(), orden: OrdenBandeja = "prioridad"): { clave: string; nombre: string; personas: T[] }[] {
  const g = new Map<string, { clave: string; nombre: string; llegada: string; personas: T[] }>();
  for (const c of l) {
    const p = c.publicidad; if (!p) continue;
    const ya = g.get(p.clave);
    if (!ya) g.set(p.clave, { clave: p.clave, nombre: p.nombre, llegada: p.llegada, personas: [c] });
    else { ya.personas.push(c); if (Date.parse(p.llegada) > Date.parse(ya.llegada)) { ya.llegada = p.llegada; ya.nombre = p.nombre; } }
  }
  const reciente = (x: { personas: T[] }) => Math.max(...x.personas.map((c) => Date.parse(c.ultimo.created_at)));
  return Array.from(g.values()).sort((a, b) => (orden === "antiguos" ? -1 : 1) * (reciente(b) - reciente(a))).map(({ clave, nombre, personas }) => ({ clave, nombre, personas: ordenarPor(personas, orden, ahora) }));
}
