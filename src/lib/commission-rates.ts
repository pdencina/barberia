// Porcentaje de comision con fecha de inicio (migracion 232). Sin filas (o sin la tabla) rige profiles.commission_rate.
export type RateStep = { from: string; rate: number }; // from = YYYY-MM-DD, ordenados de menor a mayor
export type RateSteps = Map<string, RateStep[]>;
export const INICIO = "2000-01-01";

export async function loadRateSteps(sb: any, barberIds: string[]): Promise<RateSteps> {
  const out: RateSteps = new Map();
  if (barberIds.length === 0) return out;
  const { data, error } = await sb.from("commission_rate_steps")
    .select("barber_id, effective_from, rate").in("barber_id", barberIds).order("effective_from", { ascending: true });
  if (error) {
    // Solo se tolera que falte la migracion: con cualquier otro error no se calcula con un % equivocado.
    if (error.code === "42P01" || error.code === "PGRST205") return out;
    throw new Error("No pude leer los porcentajes de comision");
  }
  for (const r of data || []) out.set(r.barber_id, [...(out.get(r.barber_id) || []), { from: String(r.effective_from).slice(0, 10), rate: Number(r.rate) }]);
  return out;
}

export const fechaDeChile = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

// % que rige el dia indicado (YYYY-MM-DD).
export function rateOn(steps: RateStep[] | undefined, day: string, fallback: number): number {
  let rate = fallback;
  for (const s of steps || []) if (s.from <= day) rate = s.rate;
  return rate;
}

export interface Tramo { rate: number; desde: string; hasta: string; servicios: number; monto: number }

// Separa las ventas de servicios de un periodo segun el % vigente el dia de cada venta.
export function tramosDeComision(steps: RateStep[] | undefined, fallback: number, first: string, last: string, ventas: Array<{ createdAt: string; servicios: number }>): Tramo[] {
  const cortes = [first, ...(steps || []).map((s) => s.from).filter((d) => d > first && d <= last)];
  const tramos: Tramo[] = [];
  for (let i = 0; i < cortes.length; i++) {
    const desde = cortes[i];
    const hasta = i + 1 < cortes.length ? diaAnterior(cortes[i + 1]) : last;
    const rate = rateOn(steps, desde, fallback);
    const prev = tramos[tramos.length - 1];
    if (prev && prev.rate === rate) { prev.hasta = hasta; continue; }
    tramos.push({ rate, desde, hasta, servicios: 0, monto: 0 });
  }
  for (const v of ventas) {
    const dia = fechaDeChile(v.createdAt);
    const t = tramos.find((x) => dia <= x.hasta) || tramos[tramos.length - 1];
    t.servicios += v.servicios;
  }
  for (const t of tramos) { t.servicios = Math.round(t.servicios); t.monto = Math.round((t.servicios * t.rate) / 100); }
  return tramos;
}

const diaAnterior = (d: string) => new Date(new Date(`${d}T12:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
const corta = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;

export const etiquetaTramo = (t: Tramo) => `Comisión ${t.rate}% sobre servicios (del ${corta(t.desde)} al ${corta(t.hasta)})`;
export const etiquetaComision = (tramos: Tramo[]) =>
  tramos.length === 1 ? `Comisión ${tramos[0].rate}% sobre servicios`
    : `Comisión sobre servicios: ${tramos.map((t) => `${t.rate}% del ${corta(t.desde)} al ${corta(t.hasta)}`).join(", ")}`;

// Guarda un cambio de % desde una fecha. La primera vez deja anotado el % anterior para todo lo de antes.
export async function saveRateStep(sb: any, barberId: string, rate: number, from: string): Promise<{ saved: boolean; error?: string }> {
  const { data: p } = await sb.from("profiles").select("tenant_id, commission_rate").eq("id", barberId).maybeSingle();
  if (!p?.tenant_id) return { saved: false };
  let steps: RateSteps;
  try { steps = await loadRateSteps(sb, [barberId]); } catch (e: any) { return { saved: false, error: e.message }; }
  const previous = Number(p.commission_rate) || 40;
  const own = steps.get(barberId) || [];
  if (previous === rate) return { saved: false }; // la ficha manda el % en cada guardado: sin cambio no hay tramo nuevo
  const rows = [{ tenant_id: p.tenant_id, barber_id: barberId, effective_from: from, rate }];
  if (own.length === 0) rows.unshift({ tenant_id: p.tenant_id, barber_id: barberId, effective_from: INICIO, rate: previous });
  const { error } = await sb.from("commission_rate_steps").upsert(rows, { onConflict: "barber_id,effective_from" });
  if (error) return error.code === "42P01" || error.code === "PGRST205" ? { saved: false } : { saved: false, error: error.message };
  return { saved: true };
}
