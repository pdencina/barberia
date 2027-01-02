import { NextRequest, NextResponse } from "next/server";
import { esNegocioDeUnaPersona } from "@/lib/negocio-una-persona";
import { createAdminSupabase, authorizeBarberManagement } from "@/lib/supabase/server";
import { todayInChile, dateStrOffset, chileDayBoundsUtc } from "@/lib/utils";
import { isLedgerEnabled } from "@/lib/ledger";
import { splitProductSales } from "@/lib/product-split";
import { fetchAbonosNetos, totalAbonos } from "@/lib/abono-neto";
import { prepaidColumnAvailable } from "@/lib/abonos-mes";
import { impuestoDe, impuestoPorVenta, leerConfigImpuesto, nombreImpuesto } from "@/lib/impuesto-auto";

const paymentMethodLabels: Record<string, string> = {
  cash: "Efectivo",
  debit_card: "Debito",
  credit_card: "Credito",
  transfer: "Transferencia",
  mixed: "Mixto",
};

// GET: Get wallet data for a professional
import { loadRateSteps, rateOn, fechaDeChile } from "@/lib/commission-rates";

export async function GET(req: NextRequest) {
  const supabase = createAdminSupabase();
  const { searchParams } = new URL(req.url);
  const barberId = searchParams.get("barberId");

  if (!barberId) return NextResponse.json({ error: "barberId required" }, { status: 400 });

  // SEGURIDAD: antes no pedia sesion y devolvia ganancias, comisiones y movimientos de cualquier profesional.
  // Ahora: el propio profesional, o admin/recepcion del mismo negocio (super_admin con cualquiera).
  const access = await authorizeBarberManagement(barberId, { allowSelf: true });
  if (!access.ok) return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  // Get barber info
  const { data: barber } = await supabase
    .from("profiles")
    .select("id, name, role, work_mode, commission_rate, rental_daily_rate, tenant_id")
    .eq("id", barberId)
    .single();

  if (!barber) return NextResponse.json({ error: "Profesional no encontrado" }, { status: 404 });

  // Con el libro encendido, lo que ve el profesional es lo que se le paga: los productos no suman a su comision (solo los cosmeticos, $2.000 c/u).
  const ledgerOn = await isLedgerEnabled(supabase, (barber as any).tenant_id || null).catch(() => false);
  // La comision se calcula sobre el precio completo: la venta solo trae lo que falto cobrar, el abono va aparte (igual que en el cierre).
  const abonoDe = (t: any) => Math.max(0, Number(t.prepaid_amount) || 0);
  const conAbono = (await prepaidColumnAvailable(supabase)) ? ", prepaid_amount" : "";
  const steps = (await loadRateSteps(supabase, [barberId])).get(barberId);
  const pct = (t: any) => rateOn(steps, t.created_at ? fechaDeChile(t.created_at) : todayInChile(), barber.commission_rate || 40) / 100;
  const comisionDe = async (rows: any[]): Promise<number> => {
    if (!ledgerOn) return Math.round(rows.reduce((s, t) => s + (Number(t.total) + abonoDe(t)) * pct(t), 0));
    const ids = rows.map((t) => t.id).filter(Boolean) as string[];
    const split = await splitProductSales(supabase, ids, (barber as any).tenant_id).catch(() => new Map());
    const esComision = (barber as any).work_mode !== "rental"; // los de arriendo no ganan comisión por cosméticos
    let servicios = 0, cosmeticos = 0;
    for (const t of rows) { const sp = t.id ? split.get(t.id) : undefined; servicios += Math.max(0, Number(t.total) + abonoDe(t) - (sp?.productTotal || 0)) * pct(t); cosmeticos += esComision ? sp?.commission || 0 : 0; }
    return Math.round(servicios) + cosmeticos;
  };

  // Punto 1 (fix de arrastre, detectado al hacer el punto 16): esta ruta seguia usando
  // `new Date().toISOString().split("T")[0]` y limites naive "T00:00:00"/"T23:59:59"
  // (sin offset) para columnas timestamptz — el mismo patron ya corregido en el resto
  // del sistema, que aca se habia quedado sin tocar. Usa los helpers de Chile como
  // todo lo demas.
  const todayStr = todayInChile();
  const [chileYear, chileMonth] = todayStr.split("-").map(Number);
  const firstOfMonth = `${chileYear}-${String(chileMonth).padStart(2, "0")}-01`;
  const daysInMonth = new Date(Date.UTC(chileYear, chileMonth, 0)).getUTCDate();
  const lastOfMonthStr = `${chileYear}-${String(chileMonth).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
  const monthStartUtc = chileDayBoundsUtc(firstOfMonth).startUtc;
  const monthEndUtc = chileDayBoundsUtc(lastOfMonthStr).endUtc; // exclusive upper bound
  const todayBounds = chileDayBoundsUtc(todayStr);

  // Earnings this month (completed transactions)
  const { data: monthTx } = await supabase
    .from("transactions")
    .select(`id, total, created_at, tip_amount, payment_method${conAbono}`)
    .eq("barber_id", barberId)
    .eq("type", "income")
    .eq("status", "completed")
    .gte("created_at", monthStartUtc)
    .lt("created_at", monthEndUtc);

  const totalSales = ((monthTx || []) as any[]).reduce((s, t) => s + Number(t.total), 0);
  // Propinas: van 100% al profesional que atendió.
  const monthTips = ((monthTx || []) as any[]).reduce((s, t: any) => s + (Number(t.tip_amount) || 0), 0);

  // Calculate earnings based on mode
  let earned = 0;
  let mode = barber.work_mode || "commission";
  // Dueño de un negocio de una sola persona: no paga comision ni arriendo (todo lo que vende es suyo).
  const soloDueno = (barber as any).role === "admin" && (await esNegocioDeUnaPersona(supabase, (barber as any).tenant_id));
  if (soloDueno) mode = "rental";

  if (mode === "commission") {
    earned = await comisionDe(monthTx || []);
  } else {
    // Rental: earnings = sales (they keep all), minus rental fee (deducted separately
    // at monthly close).
    earned = totalSales;
  }

  // Dueño que atiende solo: los abonos online tambien son suyos, por el monto que llega (sin la comision de Mercado Pago).
  // Cuentan el dia en que se pagaron; la venta posterior solo trae lo que falto, asi que no se suma dos veces.
  const abonos = soloDueno && (barber as any).tenant_id
    ? await fetchAbonosNetos(supabase, (barber as any).tenant_id, chileDayBoundsUtc(dateStrOffset(todayStr, -400)).startUtc).catch(() => [])
    : [];
  const abonosEntre = (desde: string, hasta: string) => abonos.filter((a) => { const t = new Date(a.createdAt).getTime(); return t >= new Date(desde).getTime() && t < new Date(hasta).getTime(); });
  const abonosMes = totalAbonos(abonosEntre(monthStartUtc, monthEndUtc));
  earned += abonosMes.neto;

  // Impuesto automático (si el negocio lo encendió): cuánto del mes es impuesto y cuánto queda de verdad.
  const mesChile = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit" }).format(new Date(iso)).slice(0, 7);
  const cfgImp = soloDueno ? await leerConfigImpuesto(supabase, (barber as any).tenant_id) : null;
  let impuesto: { nombre: string; monto: number; real: number } | null = null;
  if (cfgImp?.enabled) {
    const porVenta = await impuestoPorVenta(supabase, cfgImp, (monthTx || []) as any[], mesChile).catch(() => null);
    if (porVenta) {
      const mes = todayStr.slice(0, 7);
      const monto = Array.from(porVenta.values()).reduce((s, v) => s + v, 0) + abonosEntre(monthStartUtc, monthEndUtc).reduce((s, a) => s + impuestoDe(cfgImp, a.bruto, mes), 0);
      impuesto = { nombre: nombreImpuesto(cfgImp, mes), monto, real: earned - monto };
    }
  }

  // Today's earnings
  const { data: todayTx } = await supabase
    .from("transactions")
    .select(`id, total, created_at, tip_amount${conAbono}`)
    .eq("barber_id", barberId)
    .eq("type", "income")
    .eq("status", "completed")
    .gte("created_at", todayBounds.startUtc)
    .lt("created_at", todayBounds.endUtc);

  const abonosHoy = totalAbonos(abonosEntre(todayBounds.startUtc, todayBounds.endUtc)).neto;
  const todayEarnings = ((todayTx || []) as any[]).reduce((s, t) => s + Number(t.total), 0) + abonosHoy;
  const todayTips = ((todayTx || []) as any[]).reduce((s, t: any) => s + (Number(t.tip_amount) || 0), 0);
  const todayCommission = mode === "commission" ? await comisionDe(todayTx || []) : todayEarnings;

  // Projected: based on upcoming scheduled appointments
  const { data: upcomingAppts } = await supabase
    .from("appointments")
    .select("id, services:appointment_services(price)")
    .eq("barber_id", barberId)
    .in("status", ["scheduled", "confirmed"])
    .gte("date", todayStr)
    .lte("date", lastOfMonthStr);

  let projectedFromAppts = 0;
  for (const appt of upcomingAppts || []) {
    const apptTotal = ((appt as any).services || []).reduce((s: number, sv: any) => s + Number(sv.price || 0), 0);
    // Lo ya abonado de esta cita esta en «ganado»: solo falta lo que se cobra en el local.
    const pagado = abonos.filter((a) => a.appointmentId === (appt as any).id).reduce((s, a) => s + a.bruto, 0);
    projectedFromAppts += Math.max(0, apptTotal - pagado);
  }

  const projectedCommission = mode === "commission"
    ? Math.round(projectedFromAppts * (rateOn(steps, todayStr, barber.commission_rate || 40) / 100))
    : projectedFromAppts;

  const projected = earned + projectedCommission;

  // Daily breakdown (last 7 days)
  const dailyEarnings: Array<{ day: string; amount: number }> = [];
  const dayNames = ["Dom", "Lun", "Mar", "Mie", "Jue", "Vie", "Sab"];
  for (let i = 6; i >= 0; i--) {
    const dayStr = dateStrOffset(todayStr, -i);
    const dayBounds = chileDayBoundsUtc(dayStr);

    const { data: dayTx } = await supabase
      .from("transactions")
      .select(`id, total, created_at${conAbono}`)
      .eq("barber_id", barberId)
      .eq("type", "income")
      .eq("status", "completed")
      .gte("created_at", dayBounds.startUtc)
      .lt("created_at", dayBounds.endUtc);

    const dayTotal = ((dayTx || []) as any[]).reduce((s, t) => s + Number(t.total), 0) + totalAbonos(abonosEntre(dayBounds.startUtc, dayBounds.endUtc)).neto;
    const dayCommission = mode === "commission" ? await comisionDe(dayTx || []) : dayTotal;

    // Weekday from the noon-UTC instant of that calendar date, so it never shifts off
    // by a day regardless of the server's own timezone.
    const weekday = new Date(`${dayStr}T12:00:00Z`).getUTCDay();
    dailyEarnings.push({ day: dayNames[weekday], amount: dayCommission });
  }

  // Transaction count
  const txCount = monthTx?.length || 0;

  // Punto 16 (Pablo): detalle diario de movimientos, con selector de fecha/rango en el
  // frontend. Por defecto (sin from/to) trae el dia de hoy en Chile.
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const fromStr = fromParam && dateRe.test(fromParam) ? fromParam : todayStr;
  const toStr = toParam && dateRe.test(toParam) ? toParam : fromStr;
  const rangeStartUtc = chileDayBoundsUtc(fromStr).startUtc;
  const rangeEndUtc = chileDayBoundsUtc(toStr).endUtc; // exclusive upper bound

  const { data: movementsRaw } = await supabase
    .from("transactions")
    .select("id, total, payment_method, created_at, tip_amount, client:clients(name), items:transaction_items(description, quantity, unit_price)")
    .eq("barber_id", barberId)
    .eq("type", "income")
    .eq("status", "completed")
    .gte("created_at", rangeStartUtc)
    .lt("created_at", rangeEndUtc)
    .order("created_at", { ascending: false });

  // Amounts here are the full sale (client's total), not the professional's commission
  // cut — the daily/month cards above already show the commission-adjusted figures;
  // this detail list is "lo generado" per Pablo's wording (the underlying sales), same
  // as Finanzas shows for any other transaction.
  // Ventas pagadas con mas de un medio: se muestra cuanto fue con cada uno.
  const mixtas = (movementsRaw || []).filter((t: any) => t.payment_method === "mixed").map((t: any) => t.id as string);
  const pagosMixtos = new Map<string, { label: string; amount: number }[]>();
  if (mixtas.length) {
    for (let i = 0; i < mixtas.length; i += 150) {
      const { data: pg } = await supabase.from("transaction_payments").select("transaction_id, payment_method, amount").in("transaction_id", mixtas.slice(i, i + 150));
      for (const r of (pg as any[]) || []) {
        const l = pagosMixtos.get(r.transaction_id) || [];
        l.push({ label: paymentMethodLabels[r.payment_method] || r.payment_method, amount: Number(r.amount) || 0 });
        pagosMixtos.set(r.transaction_id, l);
      }
    }
  }
  const impRango = cfgImp?.enabled ? await impuestoPorVenta(supabase, cfgImp, (movementsRaw || []) as any[], mesChile).catch(() => null) : null;
  const movements = (movementsRaw || []).map((t: any) => ({
    impuesto: impRango?.get(t.id) || 0,
    id: t.id,
    createdAt: t.created_at,
    clientName: t.client?.name || "Cliente",
    service: (t.items || []).map((i: any) => i.description).filter(Boolean).join(", ") || "-",
    amount: Number(t.total),
    paymentMethod: t.payment_method,
    paymentMethodLabel: paymentMethodLabels[t.payment_method] || t.payment_method,
    tip: Number(t.tip_amount) || 0,
    payments: pagosMixtos.get(t.id) || [],
    items: (t.items || []).filter((i: any) => i.description).map((i: any) => ({ name: i.description as string, quantity: Number(i.quantity) || 1, total: (Number(i.quantity) || 1) * (Number(i.unit_price) || 0) })),
  }));

  // Cada abono del periodo como un movimiento, con el nombre de quien reservo.
  const abonosRango = abonosEntre(rangeStartUtc, rangeEndUtc);
  const citasAbono = abonosRango.map((a) => a.appointmentId).filter(Boolean) as string[];
  const infoCita = new Map<string, { cliente: string; servicio: string }>();
  for (let i = 0; i < citasAbono.length; i += 150) {
    const { data: cs } = await supabase.from("appointments").select("id, client:clients(name), services:appointment_services(service:services(name))").in("id", citasAbono.slice(i, i + 150));
    for (const c of (cs as any[]) || []) infoCita.set(c.id, { cliente: c.client?.name || "Cliente", servicio: (c.services || []).map((x: any) => x.service?.name).filter(Boolean).join(", ") });
  }
  for (const a of abonosRango) {
    const c = a.appointmentId ? infoCita.get(a.appointmentId) : undefined;
    movements.push({
      id: `abono-${a.paymentId}`,
      createdAt: a.createdAt,
      clientName: c?.cliente || "Cliente",
      service: c?.servicio ? `Abono online · ${c.servicio}` : "Abono online",
      amount: a.neto,
      paymentMethod: "online_deposit",
      paymentMethodLabel: "Mercado Pago",
      tip: 0,
      payments: [],
      items: [],
      abono: { bruto: a.bruto, comision: a.bruto - a.neto, sinNeto: a.sinNeto },
      impuesto: cfgImp?.enabled ? impuestoDe(cfgImp, a.bruto, mesChile(a.createdAt)) : 0,
    } as any);
  }
  movements.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return NextResponse.json({
    impuesto,
    abonos: abonosMes.cantidad ? { ...abonosMes, ventas: totalSales } : null,
    barber: { name: barber.name, mode, commissionRate: rateOn(steps, todayStr, barber.commission_rate), rentalRate: soloDueno ? 0 : barber.rental_daily_rate, soloDueno },
    month: {
      earned,
      totalSales,
      projected,
      projectedFromAppts: projectedCommission,
      txCount,
      tips: monthTips,
      upcomingAppts: upcomingAppts?.length || 0,
    },
    today: { earnings: todayCommission, sales: todayEarnings, tips: todayTips },
    dailyEarnings,
    movements,
    movementsRange: { from: fromStr, to: toStr },
  });
}
