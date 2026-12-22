// Asesoría contable y legal: reglas puras (sin base de datos), compartidas por el servidor y las pantallas.
export const TEMAS = [
  "Impuestos y formulario 29", "Declaración de renta", "Boletas y facturas (SII)", "Contratos y trabajadores",
  "Arriendo de sillón e independientes", "Crear o cambiar mi empresa", "Multas o fiscalización", "Otro tema",
] as const;
export const SITUACIONES = ["Persona natural", "Empresa individual (EIRL)", "SpA", "Sociedad limitada", "Aún no inicio actividades", "No estoy seguro"] as const;
export const CONTADOR = ["Sí, tengo contador", "No, lo veo yo", "No, nadie lo ve"] as const;
export const ETAPAS = { nuevo: "Nuevo", conversando: "Conversando", propuesta: "Con propuesta", cliente: "Ya es cliente", descartado: "Descartado" } as const;
export type Etapa = keyof typeof ETAPAS;
export const TIPOS_ASESOR = { contador: "Contador/a", agente: "Agente" } as const;
export type TipoAsesor = keyof typeof TIPOS_ASESOR;
export const ESTADOS_CITA = { agendada: "Agendada", realizada: "Realizada", no_asistio: "No asistió", cancelada: "Cancelada" } as const;
export type EstadoCita = keyof typeof ESTADOS_CITA;

export const MINUTOS = 20;
const PASO = MINUTOS * 60_000;
export const DIAS_AGENDA = 14;          // hasta cuántos días adelante se puede reservar
export const ANTICIPACION_MIN = 120;    // mínimo 2 horas antes, para que el consultor alcance a leer la ficha
export const EN_LINEA_MS = 90_000;      // el portal avisa cada pocos segundos que está abierto
export const MAX_ARCHIVO = 4_000_000;   // el servidor acepta envíos de hasta ~4,5 MB
export const TIPOS_ARCHIVO: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xls: "application/vnd.ms-excel",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", doc: "application/msword", csv: "text/csv",
};
export const ACEPTA = Object.keys(TIPOS_ARCHIVO).map((e) => "." + e).join(",");
export const extension = (nombre: string) => (nombre.includes(".") ? nombre.split(".").pop() || "" : "").toLowerCase();

const TZ = "America/Santiago";
const fmtPartes = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** Día "YYYY-MM-DD" y hora "HH:MM" de Chile de un instante. */
export function enChile(d: Date | string | number): { dia: string; hora: string } {
  const p = Object.fromEntries(fmtPartes.formatToParts(new Date(d)).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}
const comoUtc = (dia: string, hora: string) => Date.parse(`${dia}T${hora}:00Z`);
/** Instante real de una hora de Chile. null si esa hora no existe (la noche del cambio de hora). */
export function instanteDeChile(dia: string, hora: string): number | null {
  const pared = comoUtc(dia, hora);
  let t = pared;
  for (let i = 0; i < 3; i++) { const c = enChile(t); t += pared - comoUtc(c.dia, c.hora); }
  const c = enChile(t);
  return c.dia === dia && c.hora === hora ? t : null;
}
export const sumarDias = (dia: string, n: number) => new Date(Date.parse(dia + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
export const diaSemana = (dia: string) => new Date(dia + "T00:00:00Z").getUTCDay();

export interface Tramo { weekday: number; start_time: string; end_time: string }
export interface AgendaAsesor { tramos: Tramo[]; diasLibres: string[]; ocupadas: string[] }

/** Horas libres (instantes ISO) de un consultor, desde ahora + anticipación hasta DIAS_AGENDA. */
export function horasLibres(a: AgendaAsesor, ahora: number): string[] {
  const libres = new Set(a.diasLibres);
  const ocupadas = new Set(a.ocupadas.map((x) => Date.parse(x)));
  const hoy = enChile(ahora).dia;
  const out = new Set<number>();
  for (let i = 0; i <= DIAS_AGENDA; i++) {
    const dia = sumarDias(hoy, i);
    if (libres.has(dia)) continue;
    for (const t of a.tramos) {
      if (t.weekday !== diaSemana(dia)) continue;
      const desde = instanteDeChile(dia, t.start_time), hasta = instanteDeChile(dia, t.end_time);
      if (desde === null || hasta === null) continue;
      for (let x = desde; x + PASO <= hasta; x += PASO) if (x >= ahora + ANTICIPACION_MIN * 60_000 && !ocupadas.has(x)) out.add(x);
    }
  }
  return Array.from(out).sort((x, y) => x - y).map((x) => new Date(x).toISOString());
}

const HORA = /^([01]\d|2[0-3]):(00|20|40)$/;
/** Valida el horario semanal que guarda el consultor. Devuelve un texto si hay un error. */
export function validarTramos(v: unknown): { ok: true; tramos: Tramo[] } | { ok: false; error: string } {
  if (!Array.isArray(v) || v.length > 28) return { ok: false, error: "El horario no es válido." };
  const tramos: Tramo[] = [];
  for (const x of v as any[]) {
    const d = x?.weekday, a = String(x?.start_time || ""), b = String(x?.end_time || "");
    if (!Number.isInteger(d) || d < 0 || d > 6 || !HORA.test(a) || !HORA.test(b)) return { ok: false, error: "El horario no es válido." };
    if (b <= a) return { ok: false, error: "La hora de término debe ser después del inicio." };
    if (tramos.some((t) => t.weekday === d && a < t.end_time && b > t.start_time)) return { ok: false, error: "Hay dos tramos que se topan el mismo día." };
    tramos.push({ weekday: d, start_time: a, end_time: b });
  }
  return { ok: true, tramos };
}

export interface Ficha { necesidad: string; situacion: string; contador: string; trabajadores: string; plazo: string; preguntas: string[] }
/** Lo que el negocio cuenta antes de la reunión. Se exige lo mínimo para que los 20 minutos rindan. */
export function validarFicha(v: any): { ok: true; ficha: Ficha } | { ok: false; error: string } {
  const txt = (x: unknown, n: number) => (typeof x === "string" ? x.trim().slice(0, n) : "");
  const necesidad = txt(v?.necesidad, 2000);
  if (necesidad.length < 20) return { ok: false, error: "Cuéntanos un poco más qué necesitas resolver (al menos una frase)." };
  if (!(SITUACIONES as readonly string[]).includes(v?.situacion)) return { ok: false, error: "Elige cómo está formado tu negocio." };
  if (!(CONTADOR as readonly string[]).includes(v?.contador)) return { ok: false, error: "Cuéntanos si tienes contador." };
  const preguntas = (Array.isArray(v?.preguntas) ? v.preguntas : []).map((p: unknown) => txt(p, 300)).filter(Boolean).slice(0, 3);
  if (!preguntas.length) return { ok: false, error: "Escribe al menos una pregunta para la reunión." };
  return { ok: true, ficha: { necesidad, situacion: v.situacion, contador: v.contador, trabajadores: txt(v?.trabajadores, 40), plazo: /^\d{4}-\d{2}-\d{2}$/.test(v?.plazo) ? v.plazo : "", preguntas } };
}
export const enlaceValido = (v: unknown): v is string => { try { return typeof v === "string" && v.length <= 500 && new URL(v).protocol === "https:"; } catch { return false; } };

export const fechaLarga = (iso: string) => new Date(iso).toLocaleString("es-CL", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const fechaCorta = (iso: string) => { const c = enChile(iso); return c.dia === enChile(Date.now()).dia ? c.hora : `${c.dia.slice(8)}/${c.dia.slice(5, 7)} ${c.hora}`; };
export const tituloDia = (dia: string) => new Date(dia + "T12:00:00Z").toLocaleDateString("es-CL", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
