// Lo que Oti sabe en una pregunta: quién escribe, su negocio, el equipo y los servicios. Todo sale del servidor, nunca de la IA ni del navegador.
import { norm } from "../texto";
import type { Boveda } from "./tapar";
import type { RolOti } from "./herramientas";

export interface Miembro { id: string; nombre: string; atiende: boolean }
export interface Servicio { id: string; nombre: string; precio: number; duracion: number }
export interface Libres { horas: string[]; motivo: "vacaciones" | "bloqueado" | "cerrado" | "fuera_de_plazo" | null }
/** Referencias cortas (C1, K2, B3): la IA nunca ve ni puede inventar un id de la base. */
export class Refs {
  private m = new Map<string, string>(); private n: Record<string, number> = {};
  poner(letra: "C" | "K" | "B", id: string): string {
    for (const [k, v] of Array.from(this.m)) if (v === id && k[0] === letra) return k;
    const k = `${letra}${(this.n[letra] = (this.n[letra] || 0) + 1)}`; this.m.set(k, id); return k;
  }
  leer(letra: "C" | "K" | "B", ref: unknown): string | null { const k = String(ref ?? "").trim().toUpperCase(); return k[0] === letra ? this.m.get(k) ?? null : null; }
}
export interface Ctx {
  sb: any; tenantId: string; userId: string; rol: RolOti;
  hoy: string; ahoraMin: number;
  equipo: Miembro[]; servicios: Servicio[];
  refs: Refs; boveda: Boveda;
  libres: (barberId: string, fecha: string, duracion: number, exceptoCita?: string) => Promise<Libres>;
}

export async function cargarNegocio(sb: any, tenantId: string): Promise<{ equipo: Miembro[]; servicios: Servicio[] }> {
  const [p, s] = await Promise.all([
    sb.from("profiles").select("id, name, role, also_attends_clients").eq("tenant_id", tenantId).eq("active", true).order("name"),
    sb.from("services").select("id, name, price, duration").eq("tenant_id", tenantId).eq("active", true).order("name"),
  ]);
  if (p.error || s.error) throw new Error("No se pudo leer el negocio");
  return {
    equipo: ((p.data as any[]) || []).filter((x) => x.role !== "client").map((x) => ({ id: x.id, nombre: String(x.name || "").trim(), atiende: x.role === "barber" || !!x.also_attends_clients })),
    servicios: ((s.data as any[]) || []).map((x) => ({ id: x.id, nombre: String(x.name || "").trim(), precio: Number(x.price) || 0, duracion: Number(x.duration) || 0 })),
  };
}

type Hallado<T> = { ok: true; valor: T } | { ok: false; error: string };
function porNombre<T extends { nombre: string }>(lista: T[], buscado: string, que: string): Hallado<T> {
  const b = norm(buscado);
  const exactos = lista.filter((x) => norm(x.nombre) === b);
  if (exactos.length === 1) return { ok: true, valor: exactos[0] };
  const palabras = b.split(" ").filter(Boolean);
  const cerca = exactos.length ? exactos : lista.filter((x) => { const n = norm(x.nombre).split(" "); return palabras.length > 0 && palabras.every((w) => n.includes(w)); });
  if (cerca.length === 1) return { ok: true, valor: cerca[0] };
  return { ok: false, error: cerca.length ? `Hay más de un ${que} que calza con «${buscado}»: ${cerca.slice(0, 8).map((x) => x.nombre).join(", ")}. Pregunta cuál.` : `No existe el ${que} «${buscado}». Los que hay: ${lista.slice(0, 40).map((x) => x.nombre).join(", ")}.` };
}
export function profesional(c: Ctx, nombre: unknown): Hallado<Miembro> {
  const n = norm(String(nombre ?? ""));
  if (/^(yo|mi|mia|mi agenda|a mi)$/.test(n)) { const yo = c.equipo.find((m) => m.id === c.userId && m.atiende); return yo ? { ok: true, valor: yo } : { ok: false, error: "Quien escribe no atiende clientes: pregunta de qué profesional se trata." }; }
  return porNombre(c.equipo.filter((m) => m.atiende), String(nombre ?? ""), "profesional");
}
/** Igual que «profesional», y además exige poder cambiar SU agenda: un profesional solo cambia la suya. */
export function profesionalEditable(c: Ctx, nombre: unknown): Hallado<Miembro> {
  const p = profesional(c, nombre);
  if (p.ok && c.rol === "barber" && p.valor.id !== c.userId) return { ok: false, error: "Con esta cuenta solo se puede cambiar la agenda propia. Díselo; que lo pida a recepción o al administrador." };
  return p;
}
export const servicio = (c: Ctx, nombre: unknown) => porNombre(c.servicios, String(nombre ?? ""), "servicio");
