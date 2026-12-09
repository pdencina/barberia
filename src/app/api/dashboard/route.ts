import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentTenantId, resolveTenantForRequest, requireRole } from "@/lib/supabase/server";
import { todayInChile, chileDayBoundsUtc, dateStrOffset } from "@/lib/utils";
import { fetchAllRows } from "@/lib/accounting";
import { ventasPorMedio } from "@/lib/dashboard-format";
import { resumirCancelaciones, textoQuienCancelo, etiquetaMotivo, textoMomento, type CancelacionFila } from "@/lib/cancel-reasons";
import { parseWallClock } from "@/lib/wallclock";

const CHART_RANGES = ["7d", "14d", "mes", "1m", "3m", "12m"] as const;
type ChartRange = (typeof CHART_RANGES)[number];

interface ChartBucket {
  label: string;
  date: string; // bucket start (YYYY-MM-DD)
  endDate: string; // bucket end, exclusive (YYYY-MM-DD)
  startUtc: string;
  endUtcExclusive: string;
}

// Punto 9 (Pablo): el grafico de ventas ahora soporta 4 ventanas de tiempo para poder
// ver el crecimiento del negocio, no solo la ultima semana. Genera los "baldes" (dia,
// semana o mes segun el rango) terminando siempre en `todayStr` (el dia elegido en el
// selector de fecha del Dashboard), asi el grafico siempre respeta ese contexto.
function buildChartBuckets(todayStr: string, range: ChartRange): ChartBucket[] {
  const dayLabelsEs = ["Dom", "Lun", "Mar", "Mie", "Jue", "Vie", "Sab"];
  const monthLabelsEs = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const dayStartUtc = (d: string) => chileDayBoundsUtc(d).startUtc;

  if (range === "mes") {
    // Mes en curso: del día 1 hasta el día elegido (un balde por día)
    const n = Number(todayStr.slice(8, 10));
    return Array.from({ length: n }, (_, idx) => {
      const d = dateStrOffset(todayStr, -(n - 1 - idx));
      const next = dateStrOffset(d, 1);
      return { label: String(idx + 1), date: d, endDate: next, startUtc: dayStartUtc(d), endUtcExclusive: dayStartUtc(next) };
    });
  }

  if (range === "1m") {
    // 30 baldes diarios
    return Array.from({ length: 30 }, (_, idx) => {
      const i = 29 - idx;
      const d = dateStrOffset(todayStr, -i);
      const next = dateStrOffset(d, 1);
      return { label: (idx === 0 || d.slice(8, 10) === "01") ? `${Number(d.slice(8, 10))} ${monthLabelsEs[Number(d.slice(5, 7)) - 1].toLowerCase()}` : String(Number(d.slice(8, 10))), date: d, endDate: next, startUtc: dayStartUtc(d), endUtcExclusive: dayStartUtc(next) };
    });
  }

  if (range === "3m") {
    // 12 baldes semanales (7 dias c/u), el ultimo termina en todayStr
    return Array.from({ length: 12 }, (_, idx) => {
      const i = 11 - idx;
      const end = dateStrOffset(todayStr, -7 * i);
      const start = dateStrOffset(end, -6);
      const next = dateStrOffset(end, 1);
      const label = `${String(Number(start.slice(8, 10)))}/${String(Number(start.slice(5, 7)))}`;
      return { label, date: start, endDate: next, startUtc: dayStartUtc(start), endUtcExclusive: dayStartUtc(next) };
    });
  }

  if (range === "12m") {
    // 12 baldes mensuales (mes calendario), el ultimo es el mes de todayStr
    const [y, m] = todayStr.split("-").map(Number);
    return Array.from({ length: 12 }, (_, idx) => {
      const i = 11 - idx;
      let month = m - i;
      let year = y;
      while (month <= 0) {
        month += 12;
        year -= 1;
      }
      let nextMonth = month + 1;
      let nextYear = year;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
      }
      const start = `${year}-${String(month).padStart(2, "0")}-01`;
      const next = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
      return { label: monthLabelsEs[month - 1], date: start, endDate: next, startUtc: dayStartUtc(start), endUtcExclusive: dayStartUtc(next) };
    });
  }

  // "7d" (default) y "14d": un balde por día
  const nDias = range === "14d" ? 14 : 7;
  return Array.from({ length: nDias }, (_, idx) => {
    const i = nDias - 1 - idx;
    const d = dateStrOffset(todayStr, -i);
    const next = dateStrOffset(d, 1);
    const weekday = new Date(`${d}T12:00:00Z`).getUTCDay();
    const label = nDias === 7 ? dayLabelsEs[weekday] : (idx === 0 || d.slice(8, 10) === "01") ? `${Number(d.slice(8, 10))} ${monthLabelsEs[Number(d.slice(5, 7)) - 1].toLowerCase()}` : String(Number(d.slice(8, 10)));
    return { label, date: d, endDate: next, startUtc: dayStartUtc(d), endUtcExclusive: dayStartUtc(next) };
  });
}

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86400000);
}

export async function GET(req: NextRequest) {
  // Las ventas y numeros del negocio son solo del dueño/administrador: recepcion y profesionales tienen su agenda.
  const guard = await requireRole(["admin", "super_admin"]);
  if (!guard.ok) return guard.response;

  const supabase = createAdminSupabase();
  const { searchParams } = new URL(req.url);

  // Never trust the tenantId coming from the browser — see resolveTenantForRequest.
  const { tenantId } = await resolveTenantForRequest(searchParams.get("tenantId"));

  // Punto 8 (Pablo): antes el Dashboard solo mostraba el dia actual, sin forma de
  // revisar ventas/reservas/servicios de un dia anterior. Acepta ?date=YYYY-MM-DD y
  // recalcula "el dia elegido" / "el dia anterior a ese" en torno a el; sin parametro
  // (o si viene invalido) sigue siendo el dia de hoy en Chile, como antes. No se usa el
  // dato del navegador/servidor (Vercel corre en UTC) — ver lib/utils.ts.
  const requestedDate = searchParams.get("date");
  const todayStr = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : todayInChile();
  const yesterdayStr = dateStrOffset(todayStr, -1);
  const todayBounds = chileDayBoundsUtc(todayStr);
  const yesterdayBounds = chileDayBoundsUtc(yesterdayStr);

  // Helper to add tenant filter (skip for super_admin "ALL")
  const withTenant = (query: any) => (tenantId && tenantId !== "ALL") ? query.eq("tenant_id", tenantId) : query;

  // Sucursal (?branchId=): la PRINCIPAL (la más antigua) incluye todo lo que no tiene sucursal asignada (todo lo anterior a las sucursales);
  // las demás solo ven lo asignado a ellas. Sin ?branchId, o si el negocio tiene una sola sucursal, todo queda como siempre.
  let ramaId: string | null = null;
  let ramaSecundaria = false;
  const ramaPedida = searchParams.get("branchId");
  if (ramaPedida && /^[0-9a-f-]{36}$/i.test(ramaPedida) && tenantId && tenantId !== "ALL") {
    const { data: ramas } = await supabase.from("branches").select("id, created_at").eq("tenant_id", tenantId).eq("active", true).order("created_at", { ascending: true });
    if ((ramas || []).length > 1 && (ramas || []).some((r: any) => r.id === ramaPedida)) { ramaId = ramaPedida; ramaSecundaria = (ramas as any[])[0].id !== ramaPedida; }
  }
  const withBranch = (query: any) => {
    const q = withTenant(query);
    if (!ramaId) return q;
    return ramaSecundaria ? q.eq("branch_id", ramaId) : q.or(`branch_id.is.null,branch_id.eq.${ramaId}`);
  };

  // Todas las consultas se lanzan juntas (antes eran ~17 seguidas, una tras otra).
  const countAppts = (date: string, statuses?: string[]) => {
    let q = supabase.from("appointments").select("id", { count: "exact", head: true }).eq("date", date);
    if (statuses) q = q.in("status", statuses);
    return withBranch(q);
  };
  const incomeIn = (startUtc: string, endUtc: string) =>
    withBranch(supabase
      .from("transactions")
      .select("total")
      .eq("type", "income")
      .eq("status", "completed")
      .gte("created_at", startUtc)
      .lt("created_at", endUtc));
  // En una sucursal secundaria los clientes no tienen sucursal propia: se cuentan los nuevos que tienen citas en ella.
  const newClientsEnRama = async (startUtc: string, endUtc: string) => {
    const { data } = await supabase.from("appointments").select("client_id").eq("tenant_id", tenantId as string).eq("branch_id", ramaId as string).not("client_id", "is", null).limit(5000);
    const ids = Array.from(new Set((data || []).map((r: any) => r.client_id))) as string[];
    if (ids.length === 0) return { count: 0 };
    let n = 0;
    for (let i = 0; i < ids.length; i += 200) {
      const { count } = await supabase.from("clients").select("id", { count: "exact", head: true }).in("id", ids.slice(i, i + 200)).gte("created_at", startUtc).lt("created_at", endUtc);
      n += count || 0;
    }
    return { count: n };
  };
  const newClientsIn = (startUtc: string, endUtc: string) =>
    withTenant(supabase
      .from("clients")
      .select("id", { count: "exact", head: true })
      .gte("created_at", startUtc)
      .lt("created_at", endUtc));

  // Punto 9 (Pablo): grafico de ventas con 4 ventanas (7 dias / 1 mes / 3 meses / 12
  // meses) para ver el crecimiento del negocio de forma comoda, en vez de siempre la
  // ultima semana. Todo el rango se trae en UNA sola consulta y se agrupa en memoria
  // por balde (en vez de una consulta por dia).
  const requestedRange = searchParams.get("range");
  const chartRange: ChartRange = (CHART_RANGES as readonly string[]).includes(requestedRange || "")
    ? (requestedRange as ChartRange)
    : "7d";
  const chartBuckets = buildChartBuckets(todayStr, chartRange);
  const chartRangeStartUtc = chartBuckets[0].startUtc;
  const chartRangeEndUtc = chartBuckets[chartBuckets.length - 1].endUtcExclusive;

  // Crecimiento: total del rango elegido vs el mismo largo de dias inmediatamente
  // anterior (ej. estos ultimos 30 dias vs los 30 dias previos a esos).
  const rangeSpanDays = daysBetween(chartBuckets[0].date, chartBuckets[chartBuckets.length - 1].endDate);
  // «Este mes»: se compara con los mismos días del mes anterior (no con el mes completo).
  const mesAnterior = (d: string) => {
    let y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)) - 1, dd = Number(d.slice(8, 10));
    if (m === 0) { m = 12; y -= 1; }
    dd = Math.min(dd, new Date(Date.UTC(y, m, 0)).getUTCDate());
    return `${y}-${String(m).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  };
  const prevRangeStartDate = chartRange === "mes" ? mesAnterior(chartBuckets[0].date) : chartRange === "12m" ? `${Number(chartBuckets[0].date.slice(0, 4)) - 1}${chartBuckets[0].date.slice(4)}` : dateStrOffset(chartBuckets[0].date, -rangeSpanDays);
  const prevRangeStartUtc = chileDayBoundsUtc(prevRangeStartDate).startUtc;
  const prevRangeEndUtc = chartRange === "mes" ? chileDayBoundsUtc(mesAnterior(chartBuckets[chartBuckets.length - 1].endDate)).startUtc : chartBuckets[0].startUtc;

  // Top servicios (ultimos 30 dias). transaction_items no tiene created_at: se filtra por
  // la transaccion padre (que si tiene created_at y tenant_id) y se recorren los items en
  // memoria. El mismo query alimenta "Productos mas vendidos" (cada item es o un
  // service_id o un product_id, nunca ambos). La ventana termina en el dia elegido.
  const topServicesQuery = withBranch(supabase
    .from("transactions")
    .select("items:transaction_items(description, quantity, service_id, product_id)")
    .eq("type", "income")
    .eq("status", "completed")
    .gte("created_at", chileDayBoundsUtc(dateStrOffset(todayStr, -30)).startUtc)
    .lt("created_at", todayBounds.endUtc));

  // Aviso de stock bajo: se trae el catalogo activo y se filtra en memoria (el cliente
  // de Supabase no puede comparar dos columnas entre si en un filtro).
  const productsForStockQuery = withBranch(supabase
    .from("products")
    .select("id, name, stock, min_stock")
    .eq("active", true));

  const todayAppointmentsQuery = withBranch(supabase
    .from("appointments")
    .select(`
      id, start_time, end_time, status,
      client:clients(name),
      barber:profiles(name),
      services:appointment_services(service:services(name))
    `)
    .eq("date", todayStr)
    .in("status", ["scheduled", "confirmed", "in_progress"])
    .order("start_time", { ascending: true })
    .limit(8));

  // Proyeccion del dia: lo que falta por cobrar de las citas que aun no se completan (agendadas, confirmadas o en curso).
  // Las completadas ya estan en las ventas, asi que no se cuentan dos veces.
  const pendingApptsQuery = withBranch(supabase
    .from("appointments")
    .select("id, services:appointment_services(price)")
    .eq("date", todayStr)
    .in("status", ["scheduled", "confirmed", "in_progress"]));

  // Todas las filas del rango (con paginación: más de 1.000 ventas en 3 o 12 meses se cortaban y el gráfico quedaba corto).
  const chartTxP = fetchAllRows<any>(() => withBranch(supabase
    .from("transactions")
    .select("id, total, created_at, barber_id, payment_method")
    .eq("type", "income")
    .eq("status", "completed")
    .gte("created_at", chartRangeStartUtc)
    .lt("created_at", chartRangeEndUtc))).catch(() => [] as any[]).then((data) => ({ data }));
  const prevChartP = fetchAllRows<any>(() => withBranch(supabase
    .from("transactions")
    .select("id, total, created_at")
    .eq("type", "income")
    .eq("status", "completed")
    .gte("created_at", prevRangeStartUtc)
    .lt("created_at", prevRangeEndUtc))).catch(() => [] as any[]).then((data) => ({ data }));
  const barbersP = withTenant(supabase.from("profiles").select("id, name, role"));

  // Detalle de las cancelaciones del día: quién y por qué (migración 136; sin ella solo se cuenta cuántas).
  const cancelP = (async () => {
    // Con las columnas nuevas (136 y 138) se sabe quién, por qué canal y por qué; sin ellas se cae a lo que haya.
    const q = (cols: string) => withBranch(supabase.from("appointments").select(cols).eq("date", todayStr).in("status", ["cancelled", "no_show"]).order("start_time"));
    const base = "id, start_time, status, client:clients(name), barber:profiles!barber_id(name)";
    let r: { data: any; error: any } = await q(`${base}, cancelled_by, cancel_reason, cancel_channel, cancelled_by_user, cancelled_at, cancel_note`);
    if (r.error) r = await q(`${base}, cancelled_by, cancel_reason, cancel_channel, cancelled_by_user, cancelled_at`);
    if (r.error) r = await q(`${base}, cancelled_by, cancel_reason, cancel_channel, cancelled_by_user`);
    if (r.error) r = await q(`${base}, cancelled_by, cancel_reason`);
    if (r.error) r = await q(base);
    if (r.error) r = await q("status");
    return (r.data || []) as any[];
  })().catch(() => [] as any[]);

  const [
    { count: todayApptCount },
    { count: yesterdayApptCount },
    { data: todayTx },
    { data: yesterdayTx },
    { count: newClientsToday },
    { count: newClientsYesterday },
    { count: rescheduledToday },
    { count: rescheduledYesterday },
    { count: cancelledToday },
    { count: cancelledYesterday },
    { data: todayAppointments },
    { data: txWithItems },
    { data: allActiveProducts },
    { data: chartTxRaw },
    { data: prevChartTx },
    { data: pendingAppts },
    { data: barberRows },
    cancelRows,
  ] = await Promise.all([
    countAppts(todayStr),
    countAppts(yesterdayStr),
    incomeIn(todayBounds.startUtc, todayBounds.endUtc),
    incomeIn(yesterdayBounds.startUtc, yesterdayBounds.endUtc),
    ramaSecundaria ? newClientsEnRama(todayBounds.startUtc, todayBounds.endUtc) : newClientsIn(todayBounds.startUtc, todayBounds.endUtc),
    ramaSecundaria ? newClientsEnRama(yesterdayBounds.startUtc, yesterdayBounds.endUtc) : newClientsIn(yesterdayBounds.startUtc, yesterdayBounds.endUtc),
    countAppts(todayStr, ["confirmed"]),
    countAppts(yesterdayStr, ["confirmed"]),
    countAppts(todayStr, ["cancelled", "no_show"]),
    countAppts(yesterdayStr, ["cancelled", "no_show"]),
    todayAppointmentsQuery,
    topServicesQuery,
    productsForStockQuery,
    chartTxP,
    prevChartP,
    pendingApptsQuery,
    barbersP,
    cancelP,
  ]);

  const todayIncome = (todayTx || []).reduce((s: number, t: any) => s + Number(t.total), 0);
  const pendingIncome = (pendingAppts || []).reduce(
    (sum: number, a: any) => sum + (a.services || []).reduce((s: number, x: any) => s + Number(x.price || 0), 0),
    0
  );
  const yesterdayIncome = (yesterdayTx || []).reduce((s: number, t: any) => s + Number(t.total), 0);

  const serviceMap: Record<string, number> = {};
  const productSalesMap: Record<string, number> = {};
  for (const tx of txWithItems || []) {
    for (const item of (tx as any).items || []) {
      if (item.service_id) {
        serviceMap[item.description] = (serviceMap[item.description] || 0) + (item.quantity || 1);
      } else if (item.product_id) {
        productSalesMap[item.description] = (productSalesMap[item.description] || 0) + (item.quantity || 1);
      }
    }
  }
  const topServices = Object.entries(serviceMap)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const topProducts = Object.entries(productSalesMap)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 9);

  const lowStock = (allActiveProducts || [])
    .filter((p: any) => Number(p.stock) <= Number(p.min_stock))
    .sort((a: any, b: any) => (Number(a.stock) - Number(a.min_stock)) - (Number(b.stock) - Number(b.min_stock)))
    .slice(0, 9)
    .map((p: any) => ({ id: p.id, name: p.name, stock: Number(p.stock), minStock: Number(p.min_stock) }));

  const calcChange = (today: number, yesterday: number): number => {
    if (yesterday === 0) return today > 0 ? 100 : 0;
    return Math.round(((today - yesterday) / yesterday) * 100);
  };

  // Mismo balde del período anterior (para la línea punteada de comparación): corrido los mismos días hacia atrás;
  // en «12 meses», el mismo mes del año anterior.
  const shiftBack = (d: string) => {
    if (chartRange === "12m") return `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`;
    if (chartRange === "mes") return mesAnterior(d);
    return dateStrOffset(d, -rangeSpanDays);
  };
  const inBucket = (rows: any[] | null, a: string, b: string) => (rows || []).filter((t: any) => t.created_at >= a && t.created_at < b);
  const chartData = chartBuckets.map((b) => {
    const total = inBucket(chartTxRaw, b.startUtc, b.endUtcExclusive).reduce((sum: number, t: any) => sum + Number(t.total), 0);
    const prev = inBucket(prevChartTx, chileDayBoundsUtc(shiftBack(b.date)).startUtc, chileDayBoundsUtc(shiftBack(b.endDate)).startUtc)
      .reduce((sum: number, t: any) => sum + Number(t.total), 0);
    return { label: b.label, date: b.date, total, prev };
  });
  const chartTotal = chartData.reduce((s, d) => s + d.total, 0);
  const prevChartTotal = (prevChartTx || []).reduce((s: number, t: any) => s + Number(t.total), 0);
  const chartGrowth = calcChange(chartTotal, prevChartTotal);

  // Ventas del período por profesional y por medio de pago (gráficos del Dashboard).
  const nombreDe = new Map<string, string>((barberRows || []).map((b: any) => [b.id, b.name]));
  const esRecepcion = new Set<string>((barberRows || []).filter((b: any) => b.role === "receptionist").map((b: any) => b.id));
  const porBarbero = new Map<string, { total: number; ventas: number }>();
  let sinProfesional = { total: 0, ventas: 0 };
  for (const t of chartTxRaw || []) {
    // Ventas hechas por recepción (o sin profesional) no son de ningún profesional: van aparte para que todo sume 100 %.
    if (!t.barber_id || esRecepcion.has(t.barber_id)) { sinProfesional = { total: sinProfesional.total + (Number(t.total) || 0), ventas: sinProfesional.ventas + 1 }; continue; }
    const c = porBarbero.get(t.barber_id) || { total: 0, ventas: 0 };
    c.total += Number(t.total) || 0; c.ventas += 1; porBarbero.set(t.barber_id, c);
  }
  const ventasPorProfesional = [
    ...Array.from(porBarbero.entries()).map(([id, c]) => ({ id, name: nombreDe.get(id) || "Profesional", total: c.total, ventas: c.ventas })).sort((a, b) => b.total - a.total).slice(0, 12),
    ...(sinProfesional.total > 0 ? [{ id: "sin-profesional", name: "Recepción / sin profesional", total: sinProfesional.total, ventas: sinProfesional.ventas }] : []),
  ];
  let medios: { medio: string; nombre: string; total: number }[] = [];
  try {
    const mixtos = (chartTxRaw || []).filter((t: any) => t.payment_method === "mixed").map((t: any) => t.id);
    const trozos: string[][] = [];
    for (let i = 0; i < mixtos.length; i += 200) trozos.push(mixtos.slice(i, i + 200));
    const partes: any[] = (await Promise.all(trozos.map((c) =>
      supabase.from("transaction_payments").select("transaction_id, payment_method, amount").in("transaction_id", c).then((r: any) => r.data || [])
    ))).flat();
    medios = ventasPorMedio(chartTxRaw || [], partes);
  } catch { /* sin desglose: el resto del Dashboard sigue igual */ }

  // Detalle de cada cancelación del día: quién (cuenta exacta o cliente y canal), con quién, a qué hora y el motivo.
  const idsUsuario = Array.from(new Set(cancelRows.map((c: any) => c.cancelled_by_user).filter(Boolean)));
  const nombreUsuario = new Map<string, string>();
  if (idsUsuario.length > 0) {
    const { data: us } = await supabase.from("profiles").select("id, name").in("id", idsUsuario as string[]);
    for (const u of us || []) nombreUsuario.set((u as any).id, (u as any).name);
  }
  const cancelLista: CancelacionFila[] = cancelRows.filter((c: any) => c.id).map((c: any) => {
    const noLlego = c.status === "no_show";
    const momento = textoMomento(c.cancelled_at ? new Date(c.cancelled_at) : null, c.start_time ? parseWallClock(String(c.start_time)) : null);
    const quien = textoQuienCancelo({ cancelled_by: c.cancelled_by, cancel_channel: c.cancel_channel, userName: c.cancelled_by_user ? nombreUsuario.get(c.cancelled_by_user) : null });
    // Marcar «No llegó» antes de la hora de la cita es sospechoso (el cliente aún podía llegar): se destaca.
    const sospechosa = noLlego && !!c.cancelled_at && !!c.start_time && new Date(c.cancelled_at).getTime() < parseWallClock(String(c.start_time)).getTime() + 3 * 3600 * 1000 && momento.aviso?.includes("antes") === true;
    return {
      hora: String(c.start_time || "").match(/(\d{2}:\d{2})/)?.[1] || "",
      cliente: c.client?.name || "Cliente",
      profesional: c.barber?.name || "",
      estado: noLlego ? "no_show" : "cancelled",
      quien: noLlego ? `${c.cancelled_by ? quien.replace(/^El cliente /, "") : "Sin registrar (se marcó antes de guardar este dato)"}` : quien,
      motivo: noLlego ? "" : etiquetaMotivo(c.cancel_reason),
      nota: c.cancel_note || null,
      cuando: momento.cuando,
      aviso: momento.aviso,
      sospechosa,
    };
  });

  return NextResponse.json({
    greeting: true,
    // Punto 8: el dia efectivamente usado para calcular todo lo anterior — el frontend
    // lo necesita para saber si "hoy" mostrado corresponde al que el usuario eligio o si
    // se cayo de vuelta al actual (fecha invalida/ausente).
    date: todayStr,
    stats: {
      reservasHoy: todayApptCount || 0,
      reservasChange: calcChange(todayApptCount || 0, yesterdayApptCount || 0),
      ventasHoy: todayIncome,
      ventasPendientes: pendingIncome,
      ventasChange: calcChange(todayIncome, yesterdayIncome),
      clientesNuevos: newClientsToday || 0,
      clientesChange: calcChange(newClientsToday || 0, newClientsYesterday || 0),
      reagendamientos: rescheduledToday || 0,
      reagendamientosChange: calcChange(rescheduledToday || 0, rescheduledYesterday || 0),
      cancelaciones: cancelledToday || 0,
      cancelacionesChange: calcChange(cancelledToday || 0, cancelledYesterday || 0),
    },
    todayAppointments: todayAppointments || [],
    topServices,
    topProducts,
    lowStock,
    chartRange,
    chartData,
    chartTotal,
    chartGrowth,
    ventasPorProfesional,
    ventasPorMedio: medios,
    cancelDetalle: resumirCancelaciones(cancelRows),
    cancelLista: cancelLista,
  });
}
