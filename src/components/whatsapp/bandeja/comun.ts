import type { Publicidad, TemaChat } from "@/lib/agente/bandeja";
import type { MensajeVista } from "@/lib/agente/bandeja-vista";

export type Etiqueta = "persona" | "confuso" | "confirmacion" | "consulta";
export const ETIQUETAS: { clave: Etiqueta; titulo: string; corto: string; color: string }[] = [
  { clave: "persona", titulo: "Esperan a una persona", corto: "Responder", color: "bg-red-100 text-red-700" },
  { clave: "confuso", titulo: "No entendidas hoy", corto: "No entendida", color: "bg-amber-100 text-amber-800" },
  { clave: "consulta", titulo: "Dudas y consultas hoy", corto: "Consulta", color: "bg-sky-100 text-sky-800" },
  { clave: "confirmacion", titulo: "De confirmación hoy", corto: "Confirmación", color: "bg-emerald-100 text-emerald-700" },
];
export interface Conv { retomar?: string | null; publicidad?: Publicidad | null; tema?: TemaChat; soloConfirmacion?: boolean; caliente?: boolean; espera?: { motivo: string; desde: string; urgente: boolean } | null; ultimoCliente?: string | null; canal?: "whatsapp" | "instagram"; usuario?: string | null; pausado?: boolean; porConfirmar?: string | null; etiquetas?: Etiqueta[]; contacto: string; telefono: string | null; cliente: string | null; total: number; entrantes: number; ultimo: { texto: string; direccion: "entrante" | "saliente"; created_at: string } }
export interface Ficha { cliente: string | null; proximas: { inicio: string; profesional: string; estado: string }[]; ultima?: { inicio: string; profesional: string; estado: string } | null; interesado: { tema: string; primeraVez: string; origen: string | null; mensajes: number } | null }
export type Msg = MensajeVista;

export const telefonoBonito = (t: string | null) => { if (!t) return "Sin número"; const d = t.replace(/\D/g, ""); return d.startsWith("56") && d.length === 11 ? `+56 ${d[2]} ${d.slice(3, 7)} ${d.slice(7)}` : `+${d}`; };
// Nombre que se muestra: el cliente registrado, o el usuario de Instagram, o el teléfono.
export const nombreConv = (c: Conv) => c.cliente ?? (c.canal === "instagram" ? (c.usuario ?? "Usuario de Instagram") : telefonoBonito(c.telefono));
export const contactoConv = (c: Conv) => (c.canal === "instagram" ? (c.usuario ?? "Instagram") : telefonoBonito(c.telefono));
// Un solo formateador: crearlo por cada mensaje es de lo más lento que hace la pantalla.
const FECHA_HORA = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const DIA = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
export const hora = (iso: string) => FECHA_HORA.format(new Date(iso));
export const cuando = (inicio: string) => { const [d, h] = inicio.split("T"); const [y, m, dd] = d.split("-").map(Number); return `${DIA.format(new Date(Date.UTC(y, m - 1, dd, 12)))} a las ${h}`; };
export const TEMAS_FICHA: Record<string, string> = { curso: "el curso", barberia: "la barbería", otro: "información general" };
export const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const hace = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : `hace ${Math.floor(m / 1440)} d`; };
export const enviarJson = (url: string, cuerpo: unknown, method = "POST") => fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
