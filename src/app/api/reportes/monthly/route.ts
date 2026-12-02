import { accountingColumnsAvailable, fetchMonthTx } from "@/lib/accounting";
import { fetchAbonosRecibidos, sumarAbonos, prepaidColumnAvailable } from "@/lib/abonos-mes";
import { repartirVentas, cuadra, profesionalUnico, ingresosPorModo, type VentaCierre } from "@/lib/cierre-calculo";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant, resolveTenantForRequest } from "@/lib/supabase/server";
import { todayInChile, chileDayBoundsUtc } from "@/lib/utils";

// Punto 17 (Pablo): "profesionales duplicados en el cierre mensual" — al recrear una
// cuenta durante pruebas queda un profile_id viejo (desactivado) y uno nuevo, ambos con
// el mismo nombre, y el cierre los mostraba como dos filas separadas. No hay forma
// segura de fusionar los ids en la base de datos sin arriesgar historial, asi que se
// agrupa la vista del reporte por nombre normalizado (sin acentos/mayusculas), sumando
// el historial de todos los profile_id que compartan nombre.
function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();
}

// Una lista larga de ids en .in() supera el largo maximo de la URL y devolvia vacio en
// silencio con cientos de ventas al mes: se consulta por lotes.
async function inChunks(ids: string[], fetcher: (chunk: string[]) => PromiseLike<{ data: any[] | null }>, size = 100): Promise<any[]> {
  // Los lotes se piden a la vez (antes uno tras otro): con cientos de ventas eran decenas de viajes seguidos a la base.
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += size) batches.push(ids.slice(i, i + size));
  const results = await Promise.all(batches.map((b) => fetcher(b)));
  const out: any[] = [];
  for (const { data } of results) if (data) out.push(...data);
  return out;
}

export async function GET(req: NextRequest) {
  // Business-wide financials: owners/managers only. A professional must never pull the
  // whole salon's income from here (they were seeing it via the UI before the fix).
  const { role } = await getCurrentUserRoleAndTenant();
  if (role !== "admin" && role !== "super_admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const supabase = createAdminSupabase();
  const { searchParams } = new URL(req.url);
  // SEGURIDAD: nunca confiar directo en el tenantId de la URL — resolveTenantForRequest lo
  // reemplaza por el negocio real del usuario logueado salvo que sea super_admin.
  const { tenantId } = await resolveTenantForRequest(searchParams.get("tenantId"));
  // Punto 1 (Nico): "mes actual" por defecto debe ser el mes calendario de Chile, no el
  // UTC del server (afectaba el cierre mensual cerca de fin de mes).
  const [chileYear, chileMonth] = todayInChile().split("-").map(Number);
  const month = parseInt(searchParams.get("month") || String(chileMonth));
  const year = parseInt(searchParams.get("year") || String(chileYear));

  // Month bounds as Chile midnight-to-midnight UTC instants (not naive local-Date
  // construction, which used the server's own UTC offset for the boundary).
  const firstDayStr = `${year}-${String(month).padStart(2, "0")}-01`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lastDayStr = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
  const startDate = chileDayBoundsUtc(firstDayStr).startUtc;
  const endDate = chileDayBoundsUtc(lastDayStr).endUtc; // exclusive upper bound
  // "ALL" means super_admin (no filter, sees every business). Only apply the filter
  // when there's a real tenant id, otherwise .eq("tenant_id","ALL") matches nothing
  // and every card shows $0 for super_admin.
  const tf = (q: any) => (tenantId && tenantId !== "ALL") ? q.eq("tenant_id", tenantId) : q;

  // Ingresos y egresos por fecha contable ("Corresponde al mes"); ver src/lib/accounting.ts.
  const acc = await accountingColumnsAvailable(supabase);
  const mr = { first: firstDayStr, last: lastDayStr, startIso: startDate, endIso: endDate };
  const prepaidOk = await prepaidColumnAvailable(supabase);

  // Las consultas que no dependen entre si se lanzan juntas (antes eran 5 viajes seguidos a la base).
  // transaction_items has NO tenant_id column, so it must be scoped through the
  // transactions of THIS business/period. Without this, "Top servicios" and "Top
  // productos" mixed sale items from every business. Get this tenant's transaction ids
  // first and filter items by them.
  const [incomeTx, expenseTx, { count: appointmentsCompleted }, { count: newClients }, { data: tenantTxIds }] = await Promise.all([
    // Income / expense transactions (todas las filas, por fecha contable)
    // prepaid_amount (migración 135): parte de la venta que la clienta ya había pagado como abono. Si falta la columna, se lee sin ella.
    fetchMonthTx(supabase, { select: "id, total, payment_method, barber_id" + (prepaidOk ? ", prepaid_amount" : ""), type: "income", range: mr, scope: tf, acc }),
    fetchMonthTx(supabase, { select: "id, total", type: "expense", range: mr, scope: tf, acc }),
    // Appointments completed
    tf(supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("status", "completed")
      .gte("date", firstDayStr)
      .lte("date", lastDayStr)),
    // New clients
    tf(supabase
      .from("clients")
      .select("id", { count: "exact", head: true })
      .gte("created_at", startDate)
      .lt("created_at", endDate)),
    tf(supabase
      .from("transactions")
      .select("id")
      .eq("status", "completed")
      .gte("created_at", startDate)
      .lt("created_at", endDate)),
  ]);

  // ABONOS: lo pagado al reservar es ingreso del mes en que se recibió (no del mes en que se atiende la cita). La venta posterior
  // trae solo lo que faltaba cobrar, así nada se cuenta dos veces. Un abono devuelto no es ingreso.
  const abonosMes = await fetchAbonosRecibidos(supabase, tf, startDate, endDate);
  const abonosTotal = sumarAbonos(abonosMes);
  const abonoBarber = new Map<string, string | null>();
  const apptIdsAbono = Array.from(new Set(abonosMes.map((a) => a.appointment_id).filter(Boolean))) as string[];
  if (apptIdsAbono.length) {
    const ap = await inChunks(apptIdsAbono, (c) => supabase.from("appointments").select("id, barber_id").in("id", c));
    for (const a of ap || []) abonoBarber.set(a.id, a.barber_id || null);
  }

  const totalIncome = (incomeTx || []).reduce((s: number, t: any) => s + Number(t.total), 0) + abonosTotal;
  const totalExpenses = (expenseTx || []).reduce((s: number, t: any) => s + Number(t.total), 0);

  // Income by payment method
  const methodMap: Record<string, { total: number; count: number }> = {};
  for (const t of incomeTx || []) {
    const m = t.payment_method;
    if (!methodMap[m]) methodMap[m] = { total: 0, count: 0 };
    methodMap[m].total += Number(t.total);
    methodMap[m].count++;
  }

  // Los abonos del mes forman su propio rubro («Abonos») entre los medios de pago.
  if (abonosMes.length) methodMap["abono"] = { total: abonosTotal, count: abonosMes.length };

  // Income by barber
  const barberMap: Record<string, { total: number; count: number }> = {};
  for (const t of incomeTx || []) {
    if (!t.barber_id) continue;
    if (!barberMap[t.barber_id]) barberMap[t.barber_id] = { total: 0, count: 0 };
    barberMap[t.barber_id].total += Number(t.total);
    barberMap[t.barber_id].count++;
  }

  // El abono se atribuye al profesional de la cita; si no se sabe cuál, queda como ingreso de la casa.
  let abonosSinProfesional = 0;
  for (const a of abonosMes) {
    const b = a.appointment_id ? abonoBarber.get(a.appointment_id) : null;
    if (!b) { abonosSinProfesional += Number(a.amount) || 0; continue; }
    if (!barberMap[b]) barberMap[b] = { total: 0, count: 0 };
    barberMap[b].total += Number(a.amount) || 0; barberMap[b].count++;
  }

  const incomeIds = (incomeTx || []).map((t: any) => t.id).filter(Boolean) as string[];
  const expenseTxIds = new Set((expenseTx || []).map((t: any) => t.id));

  // Segunda tanda en paralelo: nombres/modo de los profesionales, items de servicios, de productos y de egresos.
  const barberIds = Object.keys(barberMap);
  const perfilIdsExtra: string[] = [];
  const [profilesRes, allItems, _sinUso, perfilesRes, expenseItems] = await Promise.all([
    barberIds.length > 0
      ? supabase.from("profiles").select("id, name, work_mode, active").in("id", barberIds)
      : Promise.resolve({ data: [] as any[] }),
    incomeIds.length > 0
      ? inChunks(incomeIds, (c) => supabase
          .from("transaction_items")
          .select("description, total, quantity, service_id, product_id, transaction_id")
          .in("transaction_id", c))
      : Promise.resolve([] as any[]),
    Promise.resolve([] as any[]),
    // Quién atiende clientes en este negocio (para saber si es de un solo profesional).
    (tenantId && tenantId !== "ALL")
      ? supabase.from("profiles").select("id, name, role, active, also_attends_clients, work_mode").eq("tenant_id", tenantId)
      : Promise.resolve({ data: [] as any[] }),
    expenseTxIds.size > 0
      ? inChunks(Array.from(expenseTxIds) as string[], (c) => supabase
          .from("transaction_items")
          .select("description, total, transaction_id")
          .in("transaction_id", c))
      : Promise.resolve([] as any[]),
  ]);
  // Get barber names and work mode
  const barberProfiles: Record<string, { name: string; work_mode: string; active: boolean }> = Object.fromEntries(
    (profilesRes.data || []).map((p: any) => [p.id, { name: p.name, work_mode: p.work_mode || "commission", active: p.active !== false }])
  );

  // Ventas sin profesional: en un negocio de UN solo profesional son de esa persona; en uno con equipo se muestran aparte
  // («Sin profesional asignado») para que «Ingresos por profesional» siempre sume el total del negocio.
  const unico = profesionalUnico((perfilesRes as any).data || []);
  const sinProfesional = (incomeTx || []).filter((t: any) => !t.barber_id);
  const sinProfesionalTotal = sinProfesional.reduce((a: number, t: any) => a + Number(t.total), 0);
  if (unico && sinProfesional.length > 0) {
    if (!barberMap[unico]) barberMap[unico] = { total: 0, count: 0 };
    barberMap[unico].total += sinProfesionalTotal; barberMap[unico].count += sinProfesional.length;
  }

  for (const pf of ((perfilesRes as any).data || []) as any[]) {
    if (!barberProfiles[pf.id]) barberProfiles[pf.id] = { name: pf.name, work_mode: pf.work_mode || "commission", active: pf.active !== false };
  }
  // Punto 17: agrupar por nombre normalizado para no mostrar la misma persona dos veces
  // cuando su cuenta fue recreada (id viejo desactivado + id nuevo). Se prefiere el modo
  // de trabajo del profile activo; si ninguno esta activo, se usa el primero encontrado.
  const nameGroups: Record<string, { name: string; total: number; count: number; workMode: string; hasActive: boolean }> = {};
  for (const [id, v] of Object.entries(barberMap)) {
    const profile = barberProfiles[id];
    const displayName = profile?.name || "Desconocido";
    const key = normalizeName(displayName);
    if (!nameGroups[key]) {
      nameGroups[key] = { name: displayName, total: 0, count: 0, workMode: profile?.work_mode || "commission", hasActive: false };
    }
    nameGroups[key].total += v.total;
    nameGroups[key].count += v.count;
    if (profile?.active) {
      nameGroups[key].workMode = profile.work_mode;
      nameGroups[key].hasActive = true;
    }
  }

  if (!unico && sinProfesional.length > 0) {
    nameGroups["__sin_profesional__"] = { name: "Sin profesional asignado", total: sinProfesionalTotal, count: sinProfesional.length, workMode: "commission", hasActive: false };
  }

  // Ingresos por modalidad (comisión / arriendo). Antes, en un negocio de un solo profesional, la venta sin profesional se contaba dos veces
  // en «Comisión» (una al atribuirla a esa persona y otra como «de la casa»), y Comisión quedaba mayor que el Movimiento total.
  const { comision: incomeCommission, arriendo: incomeRental } = ingresosPorModo(
    barberMap, (id) => barberProfiles[id]?.work_mode || "commission",
    { sinProfesional: (incomeTx || []).filter((t: any) => !t.barber_id).reduce((s: number, t: any) => s + Number(t.total), 0), abonosSinProfesional, unico: !!unico },
  );

  // Servicios y productos: lo realmente cobrado de cada venta se reparte entre sus líneas (descuentos incluidos), así
  // «Top servicios» + «Top productos» suman el Movimiento total. Ver src/lib/cierre-calculo.ts.
  const lineasPorVenta = new Map<string, VentaCierre["lineas"]>();
  for (const it of allItems || []) {
    const tipo = it.service_id ? "servicio" : it.product_id ? "producto" : null;
    if (!tipo) continue;
    const arr = lineasPorVenta.get(it.transaction_id) || [];
    arr.push({ description: it.description, total: Number(it.total) || 0, quantity: Number(it.quantity) || 1, tipo });
    lineasPorVenta.set(it.transaction_id, arr);
  }
  const reparto = repartirVentas((incomeTx || []).map((t: any) => ({ id: t.id, total: Number(t.total) || 0, abono: Number(t.prepaid_amount) || 0, lineas: lineasPorVenta.get(t.id) || [] })));
  const verificacion = cuadra(reparto);

  // Punto 18 (Pablo): "incorporar egresos manuales al cierre mensual" — el total ya
  // incluia los egresos manuales (electricidad, arriendo, sueldos, insumos, bebidas,
  // etc.), pero el cierre solo mostraba una cifra global sin poder ver de que se
  // componia. Se agrega el detalle agrupado por descripcion, igual que Top
  // servicios/productos, para que se vea el movimiento financiero completo.
  const expenseMap: Record<string, { total: number; count: number }> = {};
  for (const item of expenseItems || []) {
    const label = item.description || "Otro egreso";
    if (!expenseMap[label]) expenseMap[label] = { total: 0, count: 0 };
    expenseMap[label].total += Number(item.total);
    expenseMap[label].count++;
  }

  return NextResponse.json({
    period: { month, year },
    summary: {
      totalIncome,
      abonosRecibidos: abonosTotal, // ya incluidos en totalIncome (rubro «Abonos»)
      totalExpenses,
      netProfit: totalIncome - totalExpenses,
      incomeCommission,
      incomeRental,
      salonNetIncome: incomeCommission - totalExpenses, // lo que queda para la barberia
      totalTransactions: (incomeTx?.length || 0) + (expenseTx?.length || 0),
      incomeCount: incomeTx?.length || 0,
      expenseCount: expenseTx?.length || 0,
      appointmentsCompleted: appointmentsCompleted || 0,
      newClients: newClients || 0,
    },
    incomeByMethod: Object.entries(methodMap).map(([method, v]) => ({
      method, ...v,
    })),
    topServices: reparto.servicios.slice(0, 10).map((f) => ({ name: f.nombre, count: f.cantidad, total: f.cobrado, lista: f.lista, descuentos: f.descuentos })),
    topProducts: reparto.productos.slice(0, 10).map((f) => ({ name: f.nombre, count: f.cantidad, total: f.cobrado, lista: f.lista, descuentos: f.descuentos })),
    // Resumen que cuadra: servicios a lista − descuentos = servicios cobrados; + productos + sin detalle = Movimiento total.
    resumenCuadra: {
      serviciosLista: reparto.serviciosLista, descuentos: reparto.descuentos, serviciosCobrado: reparto.serviciosCobrado,
      productosCobrado: reparto.productosCobrado, sinDetalle: reparto.sinDetalle, totalIngresos: reparto.totalVentas + abonosTotal,
      abonosAplicados: reparto.abonosAplicados, cobradoEnElMes: reparto.totalVentas, abonosRecibidos: abonosTotal,
      cuadra: verificacion.ok, diferencia: verificacion.diferencia, ventasAjustadas: reparto.ventasAjustadas.length,
      ventasSinProfesional: unico ? 0 : sinProfesional.length, montoSinProfesional: unico ? 0 : sinProfesionalTotal,
    },
    incomeByBarber: Object.values(nameGroups)
      .map(({ name, total, count, workMode }) => ({ name, total, count, workMode }))
      .sort((a, b) => b.total - a.total),
    expensesDetail: Object.entries(expenseMap)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.total - a.total),
  });
}
