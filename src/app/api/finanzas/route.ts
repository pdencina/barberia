import { instanteMovimiento } from "@/lib/movimiento-fecha";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant, isManagerLevel, resolveTenantForRequest } from "@/lib/supabase/server";
import { validarMovimientoManual } from "@/lib/finanzas-validar";
import { chileDayBoundsUtc, todayInChile } from "@/lib/utils";
import { accountingColumnsAvailable, isMonthClosed, monthEnd, monthFilter, monthLabelEs, monthStart } from "@/lib/accounting";

export async function GET(req: NextRequest) {
  // SEGURIDAD: los movimientos de todo el negocio los ven solo administración y recepción (antes cualquier usuario con sesión, también profesionales).
  const manager = await isManagerLevel();
  if (!manager.userId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!manager.ok) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const supabase = createAdminSupabase();
  const { searchParams } = new URL(req.url);
  // SEGURIDAD: nunca confiar directo en el tenantId de la URL — resolveTenantForRequest lo
  // reemplaza por el negocio real del usuario logueado salvo que sea super_admin.
  const { tenantId } = await resolveTenantForRequest(searchParams.get("tenantId"));
  // SEGURIDAD: sin sesion valida no hay negocio: antes la consulta salia SIN filtro y devolvia datos de todos los negocios.
  if (!tenantId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const type = searchParams.get("type");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const barberId = searchParams.get("barberId");
  // "Mes contable": movimientos que corresponden a ese mes (aunque se hayan registrado en otro).
  const month = monthStart(searchParams.get("month"));
  const acc = await accountingColumnsAvailable(supabase);

  let query = supabase
    .from("transactions")
    .select(`
      *,
      client:clients(name),
      barber:profiles(name),
      items:transaction_items(description, total)
    `)
    .eq("status", "completed")
    .order("created_at", { ascending: false })
    // Was 100. In a busy shop, manual expenses (luz, arriendo, etc.) got pushed past the
    // 100 most-recent transactions and looked "deleted" even though they were never
    // removed. Raised so a month of activity stays visible. The date filters below narrow
    // it further when the user picks a range.
    .limit(1000);

  // "ALL" means super_admin (no filter, sees every business).
  if (tenantId && tenantId !== "ALL") query = query.eq("tenant_id", tenantId);
  if (type && type !== "ALL") query = query.eq("type", type.toLowerCase());
  if (month) {
    const last = monthEnd(month);
    query = monthFilter(query, acc, {
      first: month, last,
      startIso: chileDayBoundsUtc(month).startUtc,
      endIso: chileDayBoundsUtc(last).endUtc,
    });
  } else {
    // Los dias se miden en hora de Chile. Antes "hasta hoy" cortaba a la medianoche UTC (21:00 en Chile
    // en horario de verano), y todo lo registrado despues de las 21:00 desaparecia de la lista.
    const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
    if (isDay(from)) query = query.gte("created_at", chileDayBoundsUtc(from).startUtc);
    if (isDay(to)) query = query.lt("created_at", chileDayBoundsUtc(to).endUtc);
  }
  if (barberId) query = query.eq("barber_id", barberId);

  // Punto 5 (Pablo): al crear/editar un movimiento manual, permitir elegir a que
  // profesional corresponde. Devuelto junto con la lista de transacciones para no
  // agregar otro round-trip al abrir el modal.
  // Profesionales y también administradores que atienden clientes (ej. quien trabaja sola): antes solo role = barber, y en un
  // negocio de una sola profesional (administradora) la lista de «Corresponde a: Profesional» salía vacía.
  let barbersQuery = supabase
    .from("profiles")
    .select("id, name")
    .or("role.eq.barber,and(role.in.(admin,super_admin),also_attends_clients.eq.true)")
    .eq("active", true)
    .order("name");
  if (tenantId && tenantId !== "ALL") barbersQuery = barbersQuery.eq("tenant_id", tenantId);

  // Se pide a la vez que los movimientos (antes iba despues, un viaje mas a la base).
  const [{ data: transactions, error }, { data: barbers }] = await Promise.all([query, barbersQuery]);
  if (error) {
    console.error("finanzas GET:", error.message);
    return NextResponse.json({ transactions: [], stats: { totalIncome: 0, totalExpenses: 0, balance: 0, transactionCount: 0 } });
  }

  // "Emitido por": nombre de quien registro el movimiento (solo los hechos desde la migracion 090).
  const creatorIds = Array.from(new Set((transactions || []).map((t: any) => t.created_by).filter(Boolean)));
  if (creatorIds.length > 0) {
    const { data: creators } = await supabase.from("profiles").select("id, name").in("id", creatorIds);
    const nameById = new Map((creators || []).map((c: any) => [c.id, c.name]));
    for (const t of transactions as any[]) t.created_by_name = t.created_by ? nameById.get(t.created_by) || null : null;
  }

  // Calculate stats
  const income = (transactions || []).filter((t) => t.type === "income");
  const expenses = (transactions || []).filter((t) => t.type === "expense");
  const totalIncome = income.reduce((s, t) => s + Number(t.total), 0);
  const totalExpenses = expenses.reduce((s, t) => s + Number(t.total), 0);

  return NextResponse.json({
    transactions: transactions || [],
    barbers: barbers || [],
    stats: {
      totalIncome,
      totalExpenses,
      balance: totalIncome - totalExpenses,
      transactionCount: (transactions || []).length,
    },
  });
}

const ASSIGNED_TO_VALUES = new Set(["professional", "reception", "business"]);

export async function POST(req: NextRequest) {
  // SEGURIDAD: antes esta ruta no pedía sesión ni rol y tomaba el negocio de lo que enviara el navegador: cualquiera podía crear
  // movimientos en cualquier negocio. Ahora solo administrador; el negocio sale de la sesión (solo super_admin puede indicar otro).
  const { userId, role } = await getCurrentUserRoleAndTenant();
  if (!userId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (role !== "admin" && role !== "super_admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const supabase = createAdminSupabase();
  const body = await req.json().catch(() => ({}));
  const v = validarMovimientoManual(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const { type, description, amount, paymentMethod, notes } = v.value;
  const { assignedTo, barberId, accountingMonth } = body;

  const { searchParams } = new URL(req.url);
  const { tenantId: resolved } = await resolveTenantForRequest(typeof body?.tenantId === "string" ? body.tenantId : searchParams.get("tenantId"));
  const resolvedTenantId = resolved && resolved !== "ALL" ? resolved : null;
  if (!resolvedTenantId) {
    return NextResponse.json({ error: "No se pudo determinar el negocio para la transaccion." }, { status: 400 });
  }

  // Punto 5 (Pablo): "a quien corresponde" (Profesional/Recepcion/Negocio general).
  // Opcional para no romper otros flujos que sigan llamando a este endpoint sin el
  // campo; un valor invalido se ignora en vez de fallar la transaccion completa.
  const resolvedAssignedTo = ASSIGNED_TO_VALUES.has(assignedTo) ? assignedTo : null;
  let resolvedBarberId: string | null = resolvedAssignedTo === "professional" && typeof barberId === "string" && barberId ? barberId : null;
  if (resolvedBarberId) {
    // El profesional tiene que ser de este negocio.
    const { data: pro } = await supabase.from("profiles").select("id").eq("id", resolvedBarberId).eq("tenant_id", resolvedTenantId).maybeSingle();
    if (!pro) return NextResponse.json({ error: "El profesional no pertenece a este negocio" }, { status: 400 });
  }

  // Fecha contable ("Corresponde al mes"): por defecto el mes de hoy. Y quien emite el movimiento.
  const acc = await accountingColumnsAvailable(supabase);
  const base = {
    type,
    status: "completed",
    subtotal: amount,
    total: amount,
    payment_method: paymentMethod,
    notes,
    tenant_id: resolvedTenantId,
    assigned_to: resolvedAssignedTo,
    barber_id: resolvedBarberId,
  };
  // Fecha y hora elegidas al crear (hora de Chile). Sin ellas, el movimiento queda con el momento actual.
  let createdAt: string | null = null;
  if (body.date || body.time) {
    const inst = instanteMovimiento(body.date, body.time);
    if (!inst.ok) return NextResponse.json({ error: inst.error }, { status: 400 });
    createdAt = inst.iso;
  }
  const month = monthStart(accountingMonth) || monthStart(String(body.date || todayInChile()).slice(0, 7));
  // Mes cerrado: no se registran movimientos manuales que correspondan a el (hay que reabrirlo).
  if (acc && month && (await isMonthClosed(supabase, resolvedTenantId, month))) {
    return NextResponse.json({ error: `El mes de ${monthLabelEs(month)} esta cerrado. Reabrelo en Cierre mensual para registrar este movimiento.` }, { status: 409 });
  }
  const conFecha = createdAt ? { ...base, created_at: createdAt } : base;
  const row = acc ? { ...conFecha, accounting_month: month, created_by: userId } : conFecha;

  const { data: tx, error: txError } = await supabase
    .from("transactions")
    .insert(row)
    .select()
    .single();

  if (txError) return NextResponse.json({ error: "No se pudo registrar el movimiento" }, { status: 500 });

  await supabase.from("transaction_items").insert({
    transaction_id: tx.id,
    description,
    quantity: 1,
    unit_price: amount,
    total: amount,
  });

  return NextResponse.json(tx, { status: 201 });
}
