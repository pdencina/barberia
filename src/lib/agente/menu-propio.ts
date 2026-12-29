// Menú propio de cada negocio (migración 203, agent_whatsapp_settings.botones_menu).
// Siempre: 1 = Reservar hora, último = Otras preguntas. En medio, hasta 3 botones del negocio.
// Sin botones configurados el negocio ve el menú de siempre (igual que hoy).
import { negocioConArchivos } from "./archivos";
export interface BotonMenu { titulo: string; respuesta: string }
export const MAX_BOTONES = 3;
export const MAX_TITULO = 24; // WhatsApp admite 24 caracteres por título de fila
export const MAX_RESPUESTA = 1000;

/** Limpia lo guardado: máximo 3, título 1–24 caracteres, respuesta opcional (vacía = la responde el agente con lo que sabe). */
export function botonesValidos(raw: unknown): BotonMenu[] {
  if (!Array.isArray(raw)) return [];
  const out: BotonMenu[] = [];
  for (const b of raw) {
    if (!b || typeof b !== "object") continue;
    const titulo = typeof (b as any).titulo === "string" ? (b as any).titulo.replace(/\s+/g, " ").trim() : "";
    const respuesta = typeof (b as any).respuesta === "string" ? (b as any).respuesta.trim().slice(0, MAX_RESPUESTA) : "";
    if (!titulo || titulo.length > MAX_TITULO) continue;
    out.push({ titulo, respuesta });
    if (out.length === MAX_BOTONES) break;
  }
  return out;
}

/** Menú de quien no ha elegido el suyo: lo que sirve a cualquier rubro. El curso y la manicure son solo del negocio que los tiene (negocioConArchivos). */
export const MENU_GENERAL: BotonMenu[] = [{ titulo: "Precios y horarios", respuesta: "" }];
export function menuDelNegocio(datos: { botones?: unknown; negocio?: { linkReserva?: string | null } } | null | undefined): BotonMenu[] {
  const propios = botonesValidos(datos?.botones);
  return propios.length || !datos || negocioConArchivos(datos.negocio?.linkReserva) ? propios : MENU_GENERAL;
}
/** "Precios y horarios" sin respuesta escrita: se contesta con el catálogo, el horario y la dirección reales. */
export const pideInfoGeneral = (b: BotonMenu) => !b.respuesta && /^(?:precios|horarios|informacion|información)\b/i.test(b.titulo);

/** Números del menú propio: 1 reservar, 2..n+1 botones, n+2 otras preguntas. */
export type OpcionPropia = { tipo: "reservar" } | { tipo: "boton"; boton: BotonMenu } | { tipo: "otras" } | null;
export function opcionPropia(op: number | null, botones: BotonMenu[]): OpcionPropia {
  if (op === null || botones.length === 0) return null;
  if (op === 1) return { tipo: "reservar" };
  if (op >= 2 && op <= botones.length + 1) return { tipo: "boton", boton: botones[op - 2] };
  if (op === botones.length + 2) return { tipo: "otras" };
  return null;
}

/** Líneas numeradas del menú. La primera es "1. Deseo reservar." para que se envíe como lista igual que el menú de siempre. */
export function lineasMenuPropio(botones: BotonMenu[]): string {
  const filas = ["Deseo reservar.", ...botones.map((b) => b.titulo), "Otras preguntas."];
  return filas.map((t, i) => `${i + 1}. ${t}`).join("\n");
}

/** Filas de la lista de WhatsApp a partir del texto del menú propio (ids p1..p5 vuelven como "1".."5"). */
export function filasDesdeTexto(cuerpo: string): { id: string; title: string }[] {
  const filas: { id: string; title: string }[] = [];
  for (const m of Array.from(cuerpo.matchAll(/^([1-5])\. (.+)$/gm))) {
    const t = m[1] === "1" ? "Reservar hora" : m[2].replace(/\.$/, "");
    filas.push({ id: `p${m[1]}`, title: t.slice(0, MAX_TITULO) });
  }
  return filas;
}
