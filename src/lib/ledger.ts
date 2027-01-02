// Libro de movimientos del profesional (migracion 091). Una sola regla de signos para Arriendo y Comision.
//
// effect = +1 "a favor del profesional", -1 "en contra del profesional".
//   Comision (el negocio paga):     total = comision sobre servicios + sum(effect * monto)
//   Arriendo (el profesional paga): total = arriendo - sum(effect * monto)
//
// Lineas automaticas (salen de datos que ya existen, no se escriben en el libro):
//   - Propinas del mes (transactions.tip_amount): 100% al profesional que atendio.        effect +1
//     (Arriendo: solo la parte que recibio el negocio; lo que entro a la maquina del profesional ya lo tiene el.)
//   - Comision por venta de productos (products.sales_commission_*).                      effect +1
//   - Visitas de socios de membresía: comisión = % del profesional sobre el VALOR UNITARIO   effect +1
//     (arriendo: el negocio recibió el dinero online, se le abona el valor unitario completo).
// Lineas del libro (professional_ledger): dinero a su favor, consumibles, descuento por planilla,
// descuento/quincena y movimientos manuales.
//
// Los productos vendidos NO suman a la base de la comision del profesional (solo generan su comision aparte).

import { chileDayBoundsUtc } from "@/lib/utils";
import { fetchAllRows, monthEnd } from "@/lib/accounting";
import { computeProTax, ProTax } from "@/lib/pro-tax";
import { productCommission, type ProductRule } from "@/lib/product-commission";
import { getCosmeticRule, cosmeticAmountOn } from "@/lib/cosmetic-amount";
import { calcularProductosArriendo, repartoDeLaVenta, type ConfigNegocio, type Venta } from "@/lib/rental-products";
import { isCosmeticCategory } from "@/lib/product-commission";
import { visitasSocioPorProfesional } from "@/lib/membresias-comision";

import { loadRateSteps, rateOn, tramosDeComision, etiquetaComision, type Tramo } from "@/lib/commission-rates";

export type ProMode = "commission" | "rental";

export const LEDGER_KINDS = {
  money_in_favor: { label: "Dinero a su favor (cobrado por el negocio)", effect: 1 as 1 | -1 },
  consumable: { label: "Consumibles", effect: -1 as 1 | -1 },
  payroll_discount: { label: "Descuento por planilla", effect: -1 as 1 | -1 },
  advance: { label: "Descuento / quincena", effect: -1 as 1 | -1 },
  manual: { label: "Movimiento manual", effect: 1 as 1 | -1 }, // el admin elige el signo
} as const;
export type LedgerKind = keyof typeof LEDGER_KINDS;

export interface LedgerLine {
  key: string;
  label: string;
  amount: number;            // siempre positivo
  effect: 1 | -1;
  source: "auto" | "ledger";
  ledgerId?: string;
  reason?: string | null;
  by?: string | null;
  createdAt?: string;
}

export interface ProMonth {
  barberId: string;
  name: string;
  mode: ProMode;
  // comision
  rate?: number;
  tramos?: Tramo[];              // solo si el % cambio dentro del mes
  serviceSales?: number;
  productSales?: number;
  // arriendo
  dailyRate?: number;
  profileDailyRate?: number;    // valor habitual del profesional (ficha)
  rateOverride?: boolean;        // este mes se cambio el valor del dia a mano
  daysWorked?: number;
  autoDays?: number;
  autoDates?: string[];          // dias con citas completadas
  workedDates?: string[] | null; // dias elegidos en el calendario (null = no se uso)
  offWeekdays?: number[];        // dias de la semana libres del profesional (0 = domingo)
  daysSource?: "auto" | "manual" | "calendar";
  base: number;              // comision sobre servicios, o arriendo (dias x valor)
  baseLabel: string;
  lines: LedgerLine[];
  adjustments: number;       // sum(effect * monto)
  total: number;             // comision: base + adj ; arriendo: base - adj (negativo = el negocio le debe)
  paid: number;
  pending: number;
  paidAt: string | null;
  paidBy: string | null;
  tax: ProTax | null;        // impuesto del profesional (migracion 117); solo informativo, no cambia el total
}

const chunk = <T,>(arr: T[], n: number) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

export async function isLedgerEnabled(supabase: any, tenantId: string | null): Promise<boolean> {
  if (!tenantId || tenantId === "ALL") return false;
  try {
    const { data, error } = await supabase.from("tenants").select("pro_ledger_enabled").eq("id", tenantId).single();
    if (error) return false;
    return !!(data as any)?.pro_ledger_enabled;
  } catch {
    return false;
  }
}

export async function computeProMonths(
  supabase: any,
  o: { tenantId: string; mode: ProMode; year: number; month: number }
): Promise<ProMonth[]> {
  const { tenantId, mode, year, month } = o;
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = monthEnd(first);
  const startUtc = chileDayBoundsUtc(first).startUtc;
  const endUtc = chileDayBoundsUtc(last).endUtc;

  // Profesionales del modo pedido (work_mode vacio = comision, el valor por defecto).
  // sii_enabled/tax_rate son de la migracion 117: si aun no esta aplicada se reintenta sin ellas.
  const loadPros = (cols: string) => {
    let pq = supabase.from("profiles").select(cols)
      .eq("tenant_id", tenantId).eq("role", "barber").eq("active", true).order("name");
    return mode === "rental" ? pq.eq("work_mode", "rental") : pq.or("work_mode.eq.commission,work_mode.is.null");
  };
  let { data: pros, error: prosErr } = await loadPros("id, name, work_mode, commission_rate, rental_daily_rate, sii_enabled, tax_rate");
  if (prosErr) ({ data: pros } = await loadPros("id, name, work_mode, commission_rate, rental_daily_rate"));
  if (!pros || pros.length === 0) return [];
  const ids: string[] = pros.map((p: any) => p.id);
  const rateSteps = await loadRateSteps(supabase, ids);

  // Las consultas que no dependen unas de otras arrancan JUNTAS (antes iban una tras otra y la pantalla tardaba mucho).
  const run = (b: PromiseLike<any>): Promise<any> => Promise.resolve(b);
  // Ventas del mes de estos profesionales (sin los "[AJUSTE MANUAL]" antiguos: ahora viven en el libro).
  // prepaid_amount (migracion 135): abono pagado al reservar; la comision se calcula sobre el precio completo.
  const txsQ = (cols: string) => fetchAllRows<any>(() =>
    supabase.from("transactions").select(cols)
      .eq("tenant_id", tenantId).eq("type", "income").eq("status", "completed")
      .in("barber_id", ids).gte("created_at", startUtc).lt("created_at", endUtc)
  );
  const baseCols = "id, barber_id, total, tip_amount, notes, payment_method, created_at";
  const txsP = txsQ(baseCols + ", prepaid_amount").catch(() => txsQ(baseCols)).catch(() => [] as any[]);
  const ledgerP = run(supabase.from("professional_ledger").select("*")
    .eq("tenant_id", tenantId).eq("month", first).eq("status", "active").order("created_at", { ascending: true }));
  const settlementsP = run(supabase.from("professional_settlements").select("*")
    .eq("tenant_id", tenantId).eq("month", first).eq("mode", mode));
  const schedP = mode === "rental" ? run(supabase.from("barber_schedule").select("barber_id, day_of_week, is_working").in("barber_id", ids)) : null;
  const apptsP = mode === "rental"
    ? fetchAllRows<any>(() =>
        supabase.from("appointments").select("barber_id, date").eq("tenant_id", tenantId).eq("status", "completed").in("barber_id", ids).gte("date", first).lte("date", last)
      ).catch(() => [] as any[])
    : null;
  const recsP = mode === "rental"
    ? run(supabase.from("rental_records").select("barber_id, days_worked").eq("tenant_id", tenantId).eq("month", month).eq("year", year))
    : null;
  const sociosP = visitasSocioPorProfesional(supabase, tenantId, first, last).catch(() => new Map());
  const txs = await txsP;
  const socios = await sociosP;
  const sales = txs.filter((t) => !String(t.notes || "").startsWith("[AJUSTE MANUAL]"));
  const txBarber = new Map<string, string>(sales.map((t) => [t.id, t.barber_id]));

  // Arriendo: efectivo de sus ventas que quedo en la caja del negocio (rental_cash_to_barber = false) y se descuenta del arriendo,
  // desde el mes elegido (profiles.rental_cash_settle_from, migracion 123). Si falta la migracion o no hay mes elegido, no se descuenta nada.
  const cashHeldByBarber = new Map<string, number>();
  const cashCountedPros = new Set<string>(); // profesionales cuyo efectivo en caja ya se acredita (para no contar dos veces los productos)
  const cashToBarberPros = new Set<string>();
  if (mode === "rental") {
    try {
      const { data: cfg, error: cfgErr } = await supabase.from("profiles").select("id, rental_cash_to_barber, rental_cash_settle_from").in("id", ids);
      if (!cfgErr) {
        for (const c of cfg || []) if (c.rental_cash_to_barber) cashToBarberPros.add(c.id);
        const eligible = new Set<string>((cfg || []).filter((c: any) => !c.rental_cash_to_barber && c.rental_cash_settle_from && String(c.rental_cash_settle_from).slice(0, 10) <= first).map((c: any) => c.id));
        for (const id of Array.from(eligible)) cashCountedPros.add(id);
        const cashTx = sales.filter((t) => eligible.has(t.barber_id));
        const splitCash = new Map<string, number>();
        const mixedIds = cashTx.filter((t) => t.payment_method === "mixed").map((t) => t.id);
        for (const c of chunk(mixedIds, 200)) {
          const { data: parts } = await supabase.from("transaction_payments").select("transaction_id, amount").in("transaction_id", c).eq("payment_method", "cash");
          for (const r of parts || []) splitCash.set(r.transaction_id, (splitCash.get(r.transaction_id) || 0) + (Number(r.amount) || 0));
        }
        for (const t of cashTx) {
          const cash = t.payment_method === "cash" ? Number(t.total) || 0 : t.payment_method === "mixed" ? splitCash.get(t.id) || 0 : 0;
          if (cash > 0) cashHeldByBarber.set(t.barber_id, (cashHeldByBarber.get(t.barber_id) || 0) + cash);
        }
      }
    } catch { /* sin migracion 123: no se descuenta nada */ }
  }

  // Productos vendidos (por venta) y su comision.
  const itemResults: any[] = await Promise.all(
    chunk(sales.map((t) => t.id), 200).map((c) => run(supabase.from("transaction_items").select("transaction_id, product_id, total, quantity").in("transaction_id", c)))
  );
  const items: any[] = itemResults.flatMap((r) => r.data || []);
  const productIds = Array.from(new Set(items.map((i) => i.product_id).filter(Boolean)));
  // Solo los cosmeticos dan comision de venta (lib/product-commission.ts); consumibles y demas productos, nunca.
  const productRule = new Map<string, ProductRule>();
  const productResults: any[] = await Promise.all(
    chunk(productIds as string[], 200).map(async (c) => {
      const r = await run(supabase.from("products").select("id, category, sales_commission_type, sales_commission_value").in("id", c));
      return r.error ? run(supabase.from("products").select("id").in("id", c)) : r;
    })
  );
  for (const r of productResults) {
    if (!r.error) for (const p of r.data || []) productRule.set(p.id, { category: p.category, type: p.sales_commission_type, value: Number(p.sales_commission_value) || 0 });
  }

  const cosmeticRule = await getCosmeticRule(supabase, tenantId);
  const txCreated = new Map<string, string>(sales.map((t) => [t.id, t.created_at]));
  const productSalesByTx = new Map<string, number>();
  const productCommissionByBarber = new Map<string, number>();
  const productSalesByBarber = new Map<string, number>();
  for (const it of items) {
    if (!it.product_id) continue;
    const barberId = txBarber.get(it.transaction_id);
    if (!barberId) continue;
    const total = Number(it.total) || 0;
    productSalesByTx.set(it.transaction_id, (productSalesByTx.get(it.transaction_id) || 0) + total);
    productSalesByBarber.set(barberId, (productSalesByBarber.get(barberId) || 0) + total);
    // Solo los profesionales con pago por comisión ganan comisión por cosméticos; los de arriendo no.
    const com = mode === "commission" ? productCommission(productRule.get(it.product_id), Number(it.quantity) || 1, total, cosmeticAmountOn(cosmeticRule, txCreated.get(it.transaction_id))) : 0;
    if (com > 0) productCommissionByBarber.set(barberId, (productCommissionByBarber.get(barberId) || 0) + com);
  }

  // Arriendo: productos cosmeticos vendidos (opcional por negocio, migracion 130). Segun quien recibio la plata el profesional paga o el negocio le debe la comision.
  const rentalOwed = new Map<string, number>();
  const rentalCredit = new Map<string, number>();
  if (mode === "rental") {
    try {
      const { data: tcfg, error: tErr } = await supabase.from("tenants").select("rental_product_mode, rental_product_from, rental_card_to_barber").eq("id", tenantId).maybeSingle();
      const modo = !tErr && (tcfg as any)?.rental_product_mode === "business_collects";
      if (modo) {
        const neg: ConfigNegocio = { mode: "business_collects", from: (tcfg as any).rental_product_from ? String((tcfg as any).rental_product_from).slice(0, 10) : null, cardToBarber: (tcfg as any).rental_card_to_barber !== false };
        const { data: tr } = await supabase.from("profiles").select("id, rental_transfer_to_barber").in("id", ids);
        const transferPros = new Set<string>((tr || []).filter((x: any) => x.rental_transfer_to_barber).map((x: any) => x.id));
        const mixedIds = sales.filter((t) => t.payment_method === "mixed").map((t) => t.id);
        const parts = new Map<string, Array<{ method: string; amount: number }>>();
        for (const c of chunk(mixedIds, 200)) {
          const { data: pr } = await supabase.from("transaction_payments").select("transaction_id, payment_method, amount").in("transaction_id", c);
          for (const r of pr || []) parts.set(r.transaction_id, [...(parts.get(r.transaction_id) || []), { method: r.payment_method, amount: Number(r.amount) || 0 }]);
        }
        const ventas = new Map<string, Venta>(sales.map((t) => [t.id, { id: t.id, createdAt: t.created_at, method: t.payment_method, total: Number(t.total) || 0, parts: parts.get(t.id) }]));
        for (const id of ids) {
          const itemsPro = items.filter((it) => it.product_id && txBarber.get(it.transaction_id) === id).map((it) => {
            const total = Number(it.total) || 0;
            const rule = productRule.get(it.product_id);
            return { txId: it.transaction_id, total, isCosmetic: isCosmeticCategory(rule?.category), commission: productCommission(rule, Number(it.quantity) || 1, total, cosmeticAmountOn(cosmeticRule, txCreated.get(it.transaction_id))) };
          });
          const r = calcularProductosArriendo(itemsPro, ventas, neg, { cashToBarber: cashToBarberPros.has(id), transferToBarber: transferPros.has(id), cashCounted: cashCountedPros.has(id) });
          if (r.owed > 0) rentalOwed.set(id, r.owed);
          if (r.credit > 0) rentalCredit.set(id, r.credit);
          if (r.cashHeldAdjust > 0) cashHeldByBarber.set(id, Math.max(0, (cashHeldByBarber.get(id) || 0) - r.cashHeldAdjust));
        }
      }
    } catch { /* sin migracion 130 o con error: todo igual que antes */ }
  }

  // Servicios = venta menos lo vendido como producto (el producto no suma a la produccion).
  const serviceSalesByBarber = new Map<string, number>();
  const tipsByBarber = new Map<string, number>();
  // Arriendo: la propina solo se le acredita (baja lo que paga) si la plata la recibió el NEGOCIO. Si el cliente pagó en la
  // máquina del profesional (o en efectivo/transferencia que se queda él), ya la tiene: acreditarla sería pagársela dos veces.
  const tipShare = new Map<string, number>(); // id venta -> parte (0 a 1) de la propina que recibió el negocio
  if (mode === "rental") {
    try {
      const tipTx = sales.filter((t) => Number(t.tip_amount) > 0);
      const { data: tcfg, error: tErr } = await supabase.from("tenants").select("rental_card_to_barber").eq("id", tenantId).maybeSingle();
      const cardToBarber = tErr ? true : (tcfg as any)?.rental_card_to_barber !== false;
      const { data: pcfg, error: pErr } = await supabase.from("profiles").select("id, rental_cash_to_barber, rental_transfer_to_barber").in("id", ids);
      const cfgBy = new Map<string, any>(pErr ? [] : (pcfg || []).map((x: any) => [x.id, x]));
      const mixed = tipTx.filter((t) => t.payment_method === "mixed").map((t) => t.id);
      const parts = new Map<string, Array<{ method: string; amount: number }>>();
      for (const c of chunk(mixed, 200)) {
        const { data: pr } = await supabase.from("transaction_payments").select("transaction_id, payment_method, amount").in("transaction_id", c);
        for (const r of pr || []) parts.set(r.transaction_id, [...(parts.get(r.transaction_id) || []), { method: r.payment_method, amount: Number(r.amount) || 0 }]);
      }
      for (const t of tipTx) {
        const c = cfgBy.get(t.barber_id) || {};
        const v: Venta = { id: t.id, createdAt: t.created_at, method: t.payment_method, total: Number(t.total) || 0, parts: parts.get(t.id) };
        const { aPro } = repartoDeLaVenta(v, { mode: "off", from: null, cardToBarber }, { cashToBarber: !!c.rental_cash_to_barber, transferToBarber: !!c.rental_transfer_to_barber, cashCounted: false });
        tipShare.set(t.id, 1 - aPro);
      }
    } catch { /* sin columnas: se deja como antes (toda la propina) */ }
  }
  const servicesByBarber = new Map<string, Array<{ createdAt: string; servicios: number }>>();
  for (const t of sales) {
    const svc = Math.max(0, Number(t.total) + (Number(t.prepaid_amount) || 0) - (productSalesByTx.get(t.id) || 0));
    serviceSalesByBarber.set(t.barber_id, (serviceSalesByBarber.get(t.barber_id) || 0) + svc);
    servicesByBarber.set(t.barber_id, [...(servicesByBarber.get(t.barber_id) || []), { createdAt: t.created_at, servicios: svc }]);
    tipsByBarber.set(t.barber_id, (tipsByBarber.get(t.barber_id) || 0) + (Math.round((Number(t.tip_amount) || 0) * (mode === "rental" && tipShare.has(t.id) ? (tipShare.get(t.id) as number) : 1))));
  }

  // Arriendo: dias trabajados (citas completadas, o el valor guardado en rental_records si ya existe).
  const daysByBarber = new Map<string, Set<string>>();
  const savedDays = new Map<string, number>();
  const offByBarber = new Map<string, number[]>();
  if (mode === "rental") {
    const { data: sched } = await schedP!;
    for (const r of sched || []) {
      if (r.is_working === false) offByBarber.set(r.barber_id, [...(offByBarber.get(r.barber_id) || []), Number(r.day_of_week)]);
    }
    const appts = await apptsP!;
    for (const a of appts) {
      if (!daysByBarber.has(a.barber_id)) daysByBarber.set(a.barber_id, new Set());
      daysByBarber.get(a.barber_id)!.add(a.date);
    }
    const { data: recs } = await recsP!;
    for (const r of recs || []) savedDays.set(r.barber_id, Number(r.days_worked));
  }

  // Libro y liquidaciones.
  const { data: ledgerRows } = await ledgerP;
  const { data: settlements } = await settlementsP;
  const settlementByBarber = new Map<string, any>((settlements || []).map((s: any) => [s.barber_id, s]));
  // Arriendo: lo hecho en el libro manda sobre el valor antiguo de rental_records. Los dias elegidos en el calendario
  // mandan sobre el numero a secas.
  const manualDays = new Set<string>(savedDays.keys());
  const datesByBarber = new Map<string, string[]>();
  const ym = first.slice(0, 7);
  for (const s of settlements || []) {
    if (Array.isArray(s.worked_dates)) {
      const dates = Array.from(new Set((s.worked_dates as any[]).map(String).filter((d) => d.startsWith(ym)))).sort();
      datesByBarber.set(s.barber_id, dates);
      savedDays.set(s.barber_id, dates.length);
    } else if (s.days_override !== null && s.days_override !== undefined) {
      savedDays.set(s.barber_id, Number(s.days_override));
      manualDays.add(s.barber_id);
    }
  }

  return pros.map((p: any): ProMonth => {
    const lines: LedgerLine[] = [];
    const tips = Math.round(tipsByBarber.get(p.id) || 0);
    if (tips > 0) lines.push({ key: "auto-tips", label: "Propinas", amount: tips, effect: 1, source: "auto" });
    const prodCom = Math.round(productCommissionByBarber.get(p.id) || 0);
    const cashHeld = Math.round(cashHeldByBarber.get(p.id) || 0);
    if (cashHeld > 0) lines.push({ key: "auto-cash-held", label: "Efectivo de sus ventas que quedó en la caja del negocio", amount: cashHeld, effect: 1, source: "auto", reason: "Ya está en la caja: se descuenta del arriendo para no cobrarlo dos veces" });
    const rOwed = Math.round(rentalOwed.get(p.id) || 0), rCredit = Math.round(rentalCredit.get(p.id) || 0);
    if (rOwed > 0) lines.push({ key: "auto-rental-product-owed", label: "Productos que vendió con dinero suyo (precio menos su comisión)", amount: rOwed, effect: -1, source: "auto", reason: "El producto es del negocio: lo que recibió el profesional se rinde a fin de mes, descontando su comisión" });
    if (rCredit > 0) lines.push({ key: "auto-rental-product-credit", label: "Comisión por productos vendidos (el negocio recibió el dinero)", amount: rCredit, effect: 1, source: "auto" });
    if (prodCom > 0) lines.push({ key: "auto-product-commission", label: "Comisión por venta de productos", amount: prodCom, effect: 1, source: "auto" });
    const soc = socios.get(p.id);
    if (soc && soc.monto > 0) {
      const monto = Math.round(mode === "rental" ? soc.monto : soc.monto * rateOn(rateSteps.get(p.id), last, Number(p.commission_rate) || 40) / 100);
      if (monto > 0) lines.push({ key: "auto-membership-visits", label: mode === "rental" ? `Visitas de socios de membresía (${soc.visitas}, pagadas online al negocio)` : `Comisión por visitas de socios de membresía (${soc.visitas})`, amount: monto, effect: 1, source: "auto", reason: `Valor unitario de la membresía: ${"$" + Math.round(soc.monto).toLocaleString("es-CL")}` });
    }
    for (const r of (ledgerRows || []).filter((x: any) => x.barber_id === p.id)) {
      const kind = (LEDGER_KINDS as any)[r.kind];
      lines.push({
        key: r.id, ledgerId: r.id, source: "ledger", amount: Number(r.amount), effect: r.effect === 1 ? 1 : -1,
        label: kind?.label || "Movimiento", reason: r.reason, by: r.created_by_name, createdAt: r.created_at,
      });
    }
    const adjustments = lines.reduce((s, l) => s + l.effect * l.amount, 0);

    let base: number, baseLabel: string, extra: Partial<ProMonth>;
    if (mode === "commission") {
      const tramos = tramosDeComision(rateSteps.get(p.id), Number(p.commission_rate) || 40, first, last, servicesByBarber.get(p.id) || []);
      const rate = tramos[tramos.length - 1].rate;
      const svc = Math.round(serviceSalesByBarber.get(p.id) || 0);
      base = tramos.reduce((s, t) => s + t.monto, 0);
      baseLabel = etiquetaComision(tramos);
      extra = { rate, tramos: tramos.length > 1 ? tramos : undefined, serviceSales: svc, productSales: Math.round(productSalesByBarber.get(p.id) || 0) };
    } else {
      const profileDailyRate = Number(p.rental_daily_rate) || 29000;
      const ov = settlementByBarber.get(p.id)?.daily_rate_override;
      const rateOverride = ov !== null && ov !== undefined;
      const dailyRate = rateOverride ? Number(ov) : profileDailyRate;
      const autoDates = Array.from(daysByBarber.get(p.id) || []).sort();
      const autoDays = autoDates.length;
      const daysWorked = savedDays.has(p.id) ? (savedDays.get(p.id) as number) : autoDays;
      base = daysWorked * dailyRate;
      baseLabel = `Arriendo: ${daysWorked} día${daysWorked === 1 ? "" : "s"} × ${dailyRate.toLocaleString("es-CL")}`;
      const workedDates = datesByBarber.has(p.id) ? (datesByBarber.get(p.id) as string[]) : null;
      extra = {
        dailyRate, profileDailyRate, rateOverride, daysWorked, autoDays, autoDates, workedDates, offWeekdays: offByBarber.get(p.id) || [],
        daysSource: workedDates ? "calendar" : manualDays.has(p.id) ? "manual" : "auto",
      };
    }
    const total = mode === "commission" ? base + adjustments : base - adjustments;
    const st = settlementByBarber.get(p.id);
    const paid = st ? Number(st.amount_paid) : 0;
    return {
      barberId: p.id, name: p.name, mode, base, baseLabel, lines, adjustments, total,
      paid, pending: total - paid, paidAt: st?.paid_at || null, paidBy: st?.updated_by_name || null, ...extra,
      tax: p.sii_enabled ? computeProTax(mode, base, true, Number(p.tax_rate) || 0) : null,
    };
  });
}
