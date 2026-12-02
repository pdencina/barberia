// Membresías para clientes finales: tipos, validación y cálculo del ahorro.
// Sin valores fijos de ningún negocio: todo sale de lo que el negocio configura.

export type Modalidad = "todas" | "mensual" | "prepago";
export interface ServicioPlan { service_id: string; role: "principal" | "extra"; rule: "una_vez_al_mes" | "cada_sesion" | null; choice_group: string | null; applies_to: Modalidad }
export interface PrecioPlan { kind: "mensual" | "prepago"; months: number; price: number; active: boolean }
export interface PlanMembresia { id?: string; name: string; description?: string | null; credits_per_month: number; max_members?: number | null; active: boolean; servicios: ServicioPlan[]; precios: PrecioPlan[] }

const ent = (v: unknown) => Math.round(Number(v));

export function limpiarPlan(p: PlanMembresia | undefined): { plan: PlanMembresia } | { error: string } {
  if (!p || typeof p !== "object") return { error: "Faltan los datos del plan" };
  const name = String(p.name || "").trim().slice(0, 60);
  if (!name) return { error: "Ponle un nombre al plan" };
  const credits = ent(p.credits_per_month);
  if (!(credits >= 1 && credits <= 60)) return { error: "Sesiones al mes: entre 1 y 60" };
  const max = p.max_members == null || (p.max_members as any) === "" ? null : ent(p.max_members);
  if (max !== null && !(max >= 1)) return { error: "El tope de socios debe ser 1 o más (o vacío)" };

  const vistos = new Set<string>();
  const servicios: ServicioPlan[] = [];
  for (const s of Array.isArray(p.servicios) ? p.servicios : []) {
    if (!s?.service_id || typeof s.service_id !== "string") continue;
    const role = s.role === "extra" ? "extra" : "principal";
    const applies_to: Modalidad = s.applies_to === "mensual" || s.applies_to === "prepago" ? s.applies_to : "todas";
    const clave = `${s.service_id}|${applies_to}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    servicios.push({
      service_id: s.service_id, role, applies_to,
      rule: role === "extra" ? (s.rule === "una_vez_al_mes" ? "una_vez_al_mes" : "cada_sesion") : null,
      choice_group: role === "extra" && s.choice_group ? String(s.choice_group).slice(0, 20) : null,
    });
  }
  if (!servicios.some((s) => s.role === "principal")) return { error: "Marca al menos un servicio principal (el que gasta la sesión)" };

  const precios: PrecioPlan[] = [];
  for (const x of Array.isArray(p.precios) ? p.precios : []) {
    const kind = x?.kind === "prepago" ? "prepago" : "mensual";
    const months = kind === "mensual" ? 1 : ent(x.months);
    const price = ent(x.price);
    if (kind === "prepago" && !(months >= 2 && months <= 24)) return { error: "El prepago debe ser de 2 a 24 meses" };
    if (!(price > 0)) return { error: "Cada modalidad necesita un precio" };
    precios.push({ kind, months, price, active: x.active !== false });
  }
  if (!precios.length) return { error: "Agrega al menos una forma de pago (mensual o prepago)" };
  if (precios.filter((x) => x.kind === "mensual").length > 1) return { error: "Solo puede haber un pago mensual por plan" };

  return { plan: { id: p.id || undefined, name, description: String(p.description || "").trim().slice(0, 300) || null, credits_per_month: credits, max_members: max, active: p.active !== false, servicios, precios } };
}

// Precio normal de lo que incluye un mes del plan en una modalidad, con los precios de lista del negocio.
// Servicios principales: se toma el más caro (el cliente puede usar cualquiera). Extras del mismo grupo: el más caro del grupo.
export function valorNormalMes(plan: Pick<PlanMembresia, "credits_per_month" | "servicios">, kind: "mensual" | "prepago", precioDe: (id: string) => number) {
  const vale = plan.servicios.filter((s) => s.applies_to === "todas" || s.applies_to === kind);
  const principal = Math.max(0, ...vale.filter((s) => s.role === "principal").map((s) => precioDe(s.service_id)));
  let total = principal * plan.credits_per_month;
  const grupos = new Map<string, ServicioPlan[]>();
  vale.filter((s) => s.role === "extra").forEach((s, i) => {
    const k = s.choice_group ? `g:${s.choice_group}|${s.rule}` : `u:${i}`;
    grupos.set(k, [...(grupos.get(k) || []), s]);
  });
  for (const g of Array.from(grupos.values())) {
    const p = Math.max(0, ...g.map((s) => precioDe(s.service_id)));
    total += g[0].rule === "una_vez_al_mes" ? p : p * plan.credits_per_month;
  }
  return total;
}

export function resumenPrecio(plan: Pick<PlanMembresia, "credits_per_month" | "servicios">, precio: PrecioPlan, precioDe: (id: string) => number) {
  const meses = precio.kind === "mensual" ? 1 : precio.months;
  const sesiones = plan.credits_per_month * meses;
  const normal = valorNormalMes(plan, precio.kind, precioDe) * meses;
  return { meses, sesiones, porSesion: sesiones ? Math.round(precio.price / sesiones) : 0, normal, ahorro: Math.max(0, normal - precio.price) };
}

export const clp = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

// Etapa de prueba: el menú solo aparece en Estudio Levels (y su copia de pruebas). Después se abre a todos.
export function membresiasVisibles(nombreNegocio?: string | null): boolean {
  return /levels/i.test(nombreNegocio || "");
}
