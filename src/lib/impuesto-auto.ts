import { fetchAllRows } from "@/lib/accounting";
import { prepaidColumnAvailable } from "@/lib/abonos-mes";
import { chileDayBoundsUtc } from "@/lib/utils";

// Impuesto automático del negocio (migración 191). INFORMATIVO: se calcula al mirar, no crea egresos ni toca la caja.
// Retención de honorarios: % sobre el valor de la boleta. IVA: los precios ya lo incluyen, así que es la parte de IVA dentro del precio.
// La tasa se anota por año (cambia por ley): cada venta usa la del año en que se hizo.

export type TipoImpuesto = "retencion" | "iva";
export interface ConfigImpuesto { enabled: boolean; kind: TipoImpuesto; rates: Record<string, number>; cash: boolean; receipt: boolean }
export const CONFIG_APAGADA: ConfigImpuesto = { enabled: false, kind: "retencion", rates: {}, cash: true, receipt: false };

export function normalizarConfig(raw: any): ConfigImpuesto {
  const rates: Record<string, number> = {};
  for (const [a, v] of Object.entries(raw?.rates || {})) {
    const n = Math.round(Number(v) * 100) / 100;
    if (/^20\d{2}$/.test(a) && n > 0 && n <= 50) rates[a] = n;
  }
  return { enabled: !!raw?.enabled, kind: raw?.kind === "iva" ? "iva" : "retencion", rates, cash: raw?.cash !== false, receipt: !!raw?.receipt };
}

// Tasa de un mes: la de su año; si ese año aún no se anota, la del último año anterior anotado.
export function tasaDe(c: ConfigImpuesto, mes: string): number {
  const anio = mes.slice(0, 4);
  const usable = Object.keys(c.rates).filter((a) => a <= anio).sort().pop();
  return usable ? c.rates[usable] : 0;
}

export interface VentaImpuesto { total: number; prepaid?: number; paymentMethod?: string | null; efectivoMixto?: number }

// Parte de la venta que paga impuesto. El abono de la reserva se cuenta aparte (el día en que se pagó), salvo en la boleta.
export function baseGravada(c: ConfigImpuesto, v: VentaImpuesto, conAbono = false): number {
  const total = Math.max(0, Math.round(Number(v.total) || 0));
  const efectivo = c.cash ? 0 : v.paymentMethod === "cash" ? total : v.paymentMethod === "mixed" ? Math.min(total, Math.max(0, Math.round(v.efectivoMixto || 0))) : 0;
  return total - efectivo + (conAbono ? Math.max(0, Math.round(Number(v.prepaid) || 0)) : 0);
}

export function impuestoDe(c: ConfigImpuesto, base: number, mes: string): number {
  const t = tasaDe(c, mes);
  if (!c.enabled || !(t > 0) || !(base > 0)) return 0;
  return Math.round(c.kind === "iva" ? (base * t) / (100 + t) : (base * t) / 100);
}

export const nombreImpuesto = (c: ConfigImpuesto, mes: string) =>
  `${c.kind === "iva" ? "IVA" : "Retención boleta de honorarios"} ${String(tasaDe(c, mes)).replace(".", ",")} %`;

export async function leerConfigImpuesto(sb: any, tenantId: string | null | undefined): Promise<ConfigImpuesto> {
  if (!tenantId) return CONFIG_APAGADA;
  const { data, error } = await sb.from("tenant_settings").select("tax_config").eq("tenant_id", tenantId).maybeSingle();
  return error ? CONFIG_APAGADA : normalizarConfig((data as any)?.tax_config);
}

// Cuánto fue en efectivo de cada venta mixta (solo hace falta cuando el efectivo queda fuera).
export async function efectivoDeMixtas(sb: any, ids: string[]): Promise<Map<string, number>> {
  const m = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await sb.from("transaction_payments").select("transaction_id, payment_method, amount").in("transaction_id", ids.slice(i, i + 150));
    if (error) throw new Error(error.message);
    for (const p of (data as any[]) || []) if (p.payment_method === "cash") m.set(p.transaction_id, (m.get(p.transaction_id) || 0) + (Number(p.amount) || 0));
  }
  return m;
}

// Impuesto de cada venta (por id). `rows` necesita id, total, payment_method y created_at.
export async function impuestoPorVenta(sb: any, c: ConfigImpuesto, rows: any[], mesDe: (iso: string) => string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!c.enabled) return out;
  const mix = c.cash ? new Map<string, number>() : await efectivoDeMixtas(sb, rows.filter((t) => t.payment_method === "mixed").map((t) => t.id));
  for (const t of rows) out.set(t.id, impuestoDe(c, baseGravada(c, { total: t.total, paymentMethod: t.payment_method, efectivoMixto: mix.get(t.id) }), mesDe(t.created_at)));
  return out;
}

export interface ResumenImpuesto { ventas: number; abonos: number; base: number; impuesto: number }

// El ítem «Impuestos» de un mes para todo el negocio: ventas cobradas + abonos online del mes.
export async function resumenImpuestoMes(sb: any, c: ConfigImpuesto, tenantId: string, mes: string): Promise<ResumenImpuesto> {
  const [y, m] = mes.split("-").map(Number);
  const ini = chileDayBoundsUtc(`${mes}-01`).startUtc;
  const fin = chileDayBoundsUtc(`${mes}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`).endUtc;
  const conPrepago = await prepaidColumnAvailable(sb);
  const txs = await fetchAllRows<any>(() => sb.from("transactions").select(`id, total, payment_method, created_at${conPrepago ? ", prepaid_amount" : ""}`)
    .eq("tenant_id", tenantId).eq("type", "income").eq("status", "completed").gte("created_at", ini).lt("created_at", fin));
  let deps: any[] = [];
  try { deps = await fetchAllRows<any>(() => sb.from("booking_deposits").select("id, amount").eq("tenant_id", tenantId).eq("status", "approved").gte("created_at", ini).lt("created_at", fin)); }
  catch { /* sin la migración 131 no hay abonos */ }
  const mix = c.cash ? new Map<string, number>() : await efectivoDeMixtas(sb, txs.filter((t) => t.payment_method === "mixed").map((t) => t.id));
  let ventas = 0, base = 0, impuesto = 0;
  for (const t of txs) {
    const b = baseGravada(c, { total: t.total, paymentMethod: t.payment_method, efectivoMixto: mix.get(t.id) });
    ventas += Math.round(Number(t.total) || 0); base += b; impuesto += impuestoDe(c, b, mes);
  }
  let abonos = 0;
  for (const d of deps) { const b = Math.max(0, Math.round(Number(d.amount) || 0)); abonos += b; base += b; impuesto += impuestoDe(c, b, mes); }
  return { ventas, abonos, base, impuesto };
}

// Desglose para la boleta que recibe el cliente. Está incluido en lo que pagó: no cambia ningún monto.
export function desgloseBoleta(c: ConfigImpuesto, v: VentaImpuesto, mes: string): Array<[string, number]> | null {
  if (!c.enabled || !c.receipt) return null;
  const base = baseGravada(c, v, true);
  const imp = impuestoDe(c, base, mes);
  if (!imp) return null;
  return c.kind === "iva"
    ? [["Valor del servicio", base], ["Neto", base - imp], [nombreImpuesto(c, mes), imp]]
    : [["Valor del servicio", base], [nombreImpuesto(c, mes), -imp], ["Líquido", base - imp]];
}

export async function desgloseBoletaDeVenta(sb: any, transactionId: string): Promise<Array<[string, number]> | null> {
  const conPrepago = await prepaidColumnAvailable(sb);
  const { data: t } = await sb.from("transactions").select(`id, tenant_id, total, payment_method, created_at, type${conPrepago ? ", prepaid_amount" : ""}`).eq("id", transactionId).maybeSingle();
  if (!t || (t as any).type !== "income") return null;
  const c = await leerConfigImpuesto(sb, (t as any).tenant_id);
  if (!c.enabled || !c.receipt) return null;
  const mix = !c.cash && (t as any).payment_method === "mixed" ? await efectivoDeMixtas(sb, [transactionId]) : new Map<string, number>();
  const mes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit" }).format(new Date((t as any).created_at)).slice(0, 7);
  return desgloseBoleta(c, { total: (t as any).total, prepaid: (t as any).prepaid_amount, paymentMethod: (t as any).payment_method, efectivoMixto: mix.get(transactionId) }, mes);
}
