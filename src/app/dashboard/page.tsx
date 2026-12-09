"use client";

import { useState, useEffect, useCallback, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { formatCurrency, todayInChile, dateStrOffset } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { cacheKey, readCache, writeCache } from "@/lib/swr-cache";
import { EmptyState, EmptyIcons } from "@/components/ui/empty-state";
import { useAuth } from "@/lib/auth-context";
import { useTenant } from "@/lib/tenant-context";
import { useToast } from "@/components/ui/toast";
import { SalesChart, type ChartRange, type ChartPoint } from "@/components/dashboard/sales-chart";
import { VentasPorProfesional, MediosDePago, type VentaProfesional, type VentaMedio } from "@/components/dashboard/ventas-desglose";
import { NotasCard } from "@/components/dashboard/notas-card";
import { BranchBar } from "@/components/dashboard/branch-bar";
import { planPermite } from "@/lib/plan-access";
import { FrecuenciaCard } from "@/components/dashboard/frecuencia-card";
import { useBranch } from "@/lib/branch-context";
import { NovedadesCard } from "@/components/dashboard/novedades-card";
import { MetricInfo, type InfoMetrica } from "@/components/dashboard/metric-info";
import { consejosCancelaciones, consejosConfirmadas, consejosReservas, consejosClientesNuevos, type ResumenCancelaciones, type CancelacionFila } from "@/lib/cancel-reasons";
import { ProductCarousel, type CarouselItem } from "@/components/dashboard/product-carousel";
import { Eye, EyeOff, SlidersHorizontal, PackageX, ShoppingBag, CalendarCheck, Wallet, UserPlus, RefreshCw, CalendarX, CalendarDays } from "lucide-react";
import { PageHeader, StatCard, Panel, Segmented } from "@/components/ui/premium";
import { BusinessQuoteNote } from "@/components/dashboard/business-quote-note";
import { SuperAdminDashboard } from "@/components/dashboard/superadmin-dashboard";
import { BirthdaysCard } from "@/components/dashboard/birthdays-card";
import { AvisoCorreos } from "@/components/dashboard/aviso-correos";
import { PopupConfiguracion } from "@/components/dashboard/popup-configuracion";
import { ChecklistInicial } from "@/components/dashboard/checklist-inicial";
import { SupplyRequestsCard } from "@/components/dashboard/supply-requests-card";
import { ProblemReportsCard } from "@/components/dashboard/problem-reports-card";
import { BookingRuleCard } from "@/components/dashboard/booking-rule-card";
import Link from "next/link";

interface DashboardData {
  date?: string;
  stats: {
    reservasHoy: number;
    reservasChange: number;
    ventasHoy: number;
    ventasPendientes?: number;
    ventasChange: number;
    clientesNuevos: number;
    clientesChange: number;
    reagendamientos: number;
    reagendamientosChange: number;
    cancelaciones: number;
    cancelacionesChange: number;
  };
  todayAppointments: Array<{
    id: string;
    start_time: string;
    end_time: string;
    status: string;
    client: { name: string } | null;
    barber: { name: string } | null;
    services: Array<{ service: { name: string } }>;
  }>;
  topServices: Array<{ name: string; count: number }>;
  topProducts: Array<{ name: string; count: number }>;
  lowStock: Array<{ id: string; name: string; stock: number; minStock: number }>;
  chartRange: ChartRange;
  chartData: ChartPoint[];
  chartTotal: number;
  chartGrowth: number;
  ventasPorProfesional?: VentaProfesional[];
  ventasPorMedio?: VentaMedio[];
  cancelDetalle?: ResumenCancelaciones;
  cancelLista?: CancelacionFila[];
}

const HIDDEN_KEY = "dashboard_hidden_sections";
const AMOUNT_KEY = "dashboard_hide_amount";

function readLS(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeLS(key: string, v: string) {
  try { localStorage.setItem(key, v); } catch { /* sin almacenamiento: solo dura la sesion */ }
}

// Envoltorio para ocultar cajas del Dashboard (solo en este navegador; no borra nada).
function Sec({ id, hidden, editing, onToggle, className = "", children }: {
  id: string; hidden: Set<string>; editing: boolean; onToggle: (id: string) => void; className?: string; children: ReactNode;
}) {
  const isHidden = hidden.has(id);
  if (isHidden && !editing) return null;
  if (!editing) return <div className={`${className} [&>*]:h-full`}>{children}</div>;
  return (
    <div className={`relative ${className} ${isHidden ? "opacity-40" : ""}`}>
      <div className="[&>*]:h-full">{children}</div>
      <button
        type="button"
        onClick={() => onToggle(id)}
        className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-gray-900/85 px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg hover:bg-gray-900"
      >
        {isHidden ? <><Eye className="h-3 w-3" /> Mostrar</> : <><EyeOff className="h-3 w-3" /> Ocultar</>}
      </button>
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  // Punto 8 (Pablo): antes solo se podia ver el dia actual. Por defecto sigue siendo
  // hoy (comportamiento previo), pero ahora se puede elegir cualquier dia anterior para
  // revisar ventas, reservas y servicios de esa fecha.
  const [selectedDate, setSelectedDate] = useState(todayInChile());
  // Punto 9 (Pablo): rango del grafico de ventas — 7 dias / 1 mes / 3 meses / 12 meses,
  // para ir viendo el crecimiento del negocio de forma comoda.
  const [chartRange, setChartRange] = useState<ChartRange>("7d");
  const [chartLoading, setChartLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [metricInfo, setMetricInfo] = useState<InfoMetrica | null>(null);
  const refreshingRef = useRef(false);
  const { showToast } = useToast();
  // Personalizar: cajas ocultas + ojito del monto. Se guardan solo en este navegador.
  const [hiddenSecs, setHiddenSecs] = useState<Set<string>>(new Set());
  const [hideAmount, setHideAmount] = useState(false);
  const [editingLayout, setEditingLayout] = useState(false);
  useEffect(() => {
    try { setHiddenSecs(new Set(JSON.parse(readLS(HIDDEN_KEY) || "[]"))); } catch { /* ignorar */ }
    setHideAmount(readLS(AMOUNT_KEY) === "1");
    // El período del gráfico que cada persona eligió se recuerda en este navegador.
    const r = readLS("dashboard_chart_range");
    if (r === "7d" || r === "14d" || r === "mes" || r === "1m" || r === "3m" || r === "12m") setChartRange(r);
  }, []);
  const toggleSec = (id: string) => setHiddenSecs((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    writeLS(HIDDEN_KEY, JSON.stringify(Array.from(next)));
    return next;
  });
  const secProps = { hidden: hiddenSecs, editing: editingLayout, onToggle: toggleSec };
  const resetSecs = () => { setHiddenSecs(new Set()); writeLS(HIDDEN_KEY, "[]"); setHideAmount(false); writeLS(AMOUNT_KEY, "0"); };
  const toggleAmount = () => setHideAmount((v) => { writeLS(AMOUNT_KEY, v ? "0" : "1"); return !v; });

  // Explicación de cada tarjeta (qué es, cómo se calcula y cómo mejorarla), con los números reales del día elegido.
  const abrirInfo = (k: "reservas" | "clientes" | "confirmadas" | "cancelaciones") => {
    if (!data) return;
    const st = data.stats;
    const cancel: ResumenCancelaciones = data.cancelDetalle || { total: st.cancelaciones, canceladas: st.cancelaciones, noLlegaron: 0, porQuien: [], motivos: [], sinRegistro: st.cancelaciones };
    const e = { reservas: st.reservasHoy, confirmadas: st.reagendamientos, clientesNuevos: st.clientesNuevos, reservasCambio: st.reservasChange, clientesCambio: st.clientesChange, cancelacionesCambio: st.cancelacionesChange, cancel };
    const dia = isToday ? "hoy" : "ese día";
    const defs: Record<string, InfoMetrica> = {
      reservas: { titulo: isToday ? "Reservas hoy" : "Reservas", valor: String(st.reservasHoy),
        que: `Todas las citas que hay en la agenda ${dia}, de todos los profesionales. Incluye las que ya se atendieron, las pendientes y también las canceladas o a las que el cliente no llegó.`,
        calculo: "Cuenta las citas con fecha de " + dia + ". El porcentaje compara con el día anterior.", consejos: consejosReservas(e) },
      clientes: { titulo: "Clientes nuevos", valor: String(st.clientesNuevos),
        que: `Personas que se registraron por primera vez ${dia}: reservando online o creadas por el equipo. No cuenta a los clientes que ya existían y volvieron.`,
        calculo: "Cuenta los clientes creados " + dia + ". El porcentaje compara con el día anterior.", consejos: consejosClientesNuevos(e) },
      confirmadas: { titulo: "Citas confirmadas", valor: String(st.reagendamientos),
        que: `Citas de ${dia} que ya están confirmadas: el cliente confirmó que va a ir (desde el recordatorio) o el equipo la marcó como confirmada. Sirve para saber con cuántos clientes puedes contar de verdad.`,
        calculo: "Cuenta las citas de " + dia + " en estado «Confirmado». No mide reagendamientos: el sistema no registra cuándo una cita se mueve de hora.", consejos: consejosConfirmadas(e) },
      cancelaciones: { titulo: "Cancelaciones", valor: String(st.cancelaciones),
        que: `Citas de ${dia} que se cancelaron, más las que quedaron como «No presentado» (el cliente no llegó). Cada una es un horario que pudo venderse.`,
        calculo: "Cuenta las citas de " + dia + " en estado «Cancelado» o «No presentado». Abajo ves quién canceló y el motivo, cuando quedó registrado.", consejos: consejosCancelaciones(e), cancel, lista: data.cancelLista },
    };
    setMetricInfo(defs[k]);
  };
  const { user, effectiveRole, isAtLeast } = useAuth();
  const { branches: sucursales, activeBranch, loading: sucursalesCargando } = useBranch();
  // Con más de una sucursal, el Dashboard se filtra por la sucursal activa (la principal incluye lo que aún no tiene sucursal).
  const ramaActiva = sucursales.length > 1 ? activeBranch : null;
  // El cuadro «Veces al mes por cliente» es del negocio completo: solo administración y en la sucursal principal.
  const { tenant, loading: tenantLoading, isOverriding } = useTenant();
  const planActual = tenant?.plan;
  const sinPlan = !planActual;                       // super admin sin negocio u otro caso sin plan: se muestra todo como siempre
  const puede = (c: Parameters<typeof planPermite>[1]) => sinPlan || planPermite(planActual, c);
  const conVentas = puede("ventas");
  const conFrecuencia = isAtLeast("admin") && (!ramaActiva || ramaActiva.principal) && puede("reportesAvanzados");
  // Super Admin (sin "Entrar" a una empresa): ve el panel de plataforma, no el de un negocio.
  const isSuperView = effectiveRole === "super_admin" && !isOverriding;
  const isToday = selectedDate === todayInChile();
  const router = useRouter();
  // Plan Lite (solo agenda, Oti con billetera): su inicio es la agenda, no el Dashboard.
  useEffect(() => { if (!tenantLoading && tenant?.plan === "lite") router.replace("/dashboard/calendario"); }, [tenantLoading, tenant?.plan, router]);

  // Item 37 (Nico, 27-sep): un negocio nuevo (admin) que aun no completo el wizard de
  // bienvenida es mandado ahi apenas cae en el dashboard, en vez de ver metricas vacias.
  // Solo aplica al admin del negocio -- un barbero/recepcionista que se loguea despues no
  // tiene por que ver el wizard de puesta en marcha, eso lo hace el dueño una sola vez.
  // Un super_admin sin tenant (tenant === null) tampoco cae aca.
  useEffect(() => {
    if (tenantLoading || !tenant) return;
    if (effectiveRole === "admin" && !tenant.onboarding_completed) {
      router.replace("/dashboard/onboarding");
    }
  }, [tenantLoading, tenant, effectiveRole, router]);

  // Carga del Dashboard. La usan la carga inicial, el refresco automatico de cada 30 s y el boton Actualizar.
  //  - normal: igual que siempre (muestra el giro del grafico salvo que sea "silent").
  //  - strict: solo da por buena una respuesta correcta; si falla, NO toca lo que se ve y devuelve false.
  // Clave de lo que hay en pantalla: una respuesta mala solo se descarta si ya se ve lo MISMO (mismo dia y rango), no otro dia.
  const shownKeyRef = useRef<string | null>(null);
  const loadDashboard = useCallback(async (opts?: { silent?: boolean; strict?: boolean }): Promise<boolean> => {
    const params = new URLSearchParams({ date: selectedDate, range: chartRange });
    if (tenant?.id) params.set("tenantId", tenant.id);
    if (ramaActiva?.id) params.set("branchId", ramaActiva.id);
    // Cache de lectura (por usuario, negocio, dia y rango): si hay algo reciente se muestra al tiro y los numeros
    // se animan cuando llega lo actualizado. Solo en cargas normales; el refresco silencioso de 30 s y "Actualizar" no la usan.
    const ckey = cacheKey(["dashboard", user?.id, tenant?.id, ramaActiva?.id || "", selectedDate, chartRange]);
    if (!opts?.silent) {
      const cached = readCache<DashboardData>(ckey);
      if (cached?.stats) {
        setData(cached);
        shownKeyRef.current = ckey;
        setLoading(false);
      }
      setChartLoading(true);
    }
    try {
      const r = await fetch(`/api/dashboard?${params.toString()}`, { cache: "no-store" });
      const d = await r.json();
      const valid = r.ok && !!d && !!d.stats;
      if (opts?.strict && !valid) return false;
      // Si la respuesta no sirve y ya hay datos en pantalla (por ejemplo los guardados), no se pisan con un error.
      if (!valid && ckey && shownKeyRef.current === ckey) return false;
      setData(d);
      if (valid) { shownKeyRef.current = ckey; writeCache(ckey, d); }
      return true;
    } catch {
      return false;
    } finally {
      setLoading(false);
      setChartLoading(false);
    }
  }, [selectedDate, chartRange, tenant?.id, user?.id, ramaActiva?.id]);

  useEffect(() => {
    if (tenantLoading || sucursalesCargando) return;
    if (isSuperView) { setLoading(false); return; }

    loadDashboard();

    // Auto-refresh every 30 seconds — only useful while looking at today; a past day's
    // numbers don't change, so polling them would just be wasted requests.
    if (!isToday) return;
    const interval = setInterval(() => { if (!refreshingRef.current) loadDashboard({ silent: true }); }, 30000);
    return () => clearInterval(interval);
  }, [loadDashboard, tenantLoading, sucursalesCargando, isToday, isSuperView]);

  // Boton Actualizar: vuelve a pedir los datos de lo que se esta viendo (mismo dia y rango del grafico), sin recargar.
  const handleRefresh = async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    const ok = await loadDashboard({ silent: true, strict: true });
    showToast(ok ? "Actualizado" : "No se pudo actualizar. Revisa tu conexión e inténtalo de nuevo.", ok ? "success" : "error");
    refreshingRef.current = false;
    setRefreshing(false);
  };

  if (isSuperView) return <SuperAdminDashboard />;

  if (loading) return <Spinner />;

  // Si el perfil no tiene nombre guardado, el nombre es el correo: se usa solo lo anterior a la @.
  const firstName = (user?.name?.includes("@") ? user.name.split("@")[0] : user?.name?.split(" ")[0]) || "Usuario";
  // El titulo de fecha debe reflejar el dia elegido, no siempre "hoy" del navegador.
  const selectedDateLabel = new Intl.DateTimeFormat("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Santiago",
  }).format(new Date(`${selectedDate}T12:00:00Z`));

  // If no data (no tenant or empty), show empty dashboard
  if (!data) {
    return (
      <div className="p-3 md:p-6 animate-fade-in">
        <div className="mb-6">
          <h1 className="text-2xl md:text-3xl font-bold text-brand-dark tracking-tight">Hola, {firstName}</h1>
          <p className="text-brand-gray text-sm mt-1">Tu dashboard esta vacio. Agrega servicios y clientes para empezar.</p>
        </div>
      </div>
    );
  }

  // Carrusel de stock bajo. Estados: "Descuadrado" (stock negativo: se vendio mas de lo que
  // estaba cargado en el inventario, falta registrar el ingreso), "Sin stock" (0) y "Bajo"
  // (en o bajo el minimo pero queda). Se muestra "N uds · mín. M" en vez de "N/M" para que
  // no parezca una fraccion.
  const lowStockItems: CarouselItem[] = (data.lowStock || []).map((p) => {
    const state = p.stock < 0 ? "Descuadrado" : p.stock === 0 ? "Sin stock" : "Bajo";
    return {
      id: p.id,
      primary: p.name,
      secondary: `${p.stock} uds · mín. ${p.minStock} · ${state}`,
      tone: p.stock <= 0 ? "danger" : "warning",
    } as CarouselItem;
  });

  const topProductItems: CarouselItem[] = (data.topProducts || []).map((p, i) => ({
    id: p.name,
    primary: p.name,
    secondary: `${p.count} vendidos`,
    tone: i === 0 ? "success" : "neutral",
  }));

  const yesterday = dateStrOffset(todayInChile(), -1);
  const dayValue: "today" | "yesterday" | "" = isToday ? "today" : selectedDate === yesterday ? "yesterday" : "";
  const maxServiceCount = Math.max(...data.topServices.map((sv) => sv.count), 1);
  const statusBadge: Record<string, { label: string; cls: string }> = {
    completed: { label: "Completada", cls: "bg-emerald-500/10 text-emerald-500" },
    cancelled: { label: "Cancelada", cls: "bg-red-500/10 text-red-500" },
    no_show: { label: "No asistió", cls: "bg-amber-500/10 text-amber-500" },
  };

  return (
    <div className="mx-auto max-w-7xl space-y-3 md:space-y-6 p-3 md:p-8">
      {/* Header */}
      <PageHeader
        title={`Hola, ${firstName}`}
        inline
        subtitle={isToday ? "Resumen de hoy" : `Resumen del ${selectedDateLabel}`}
        actions={
          // Una sola fila en el celular: [Hoy|Ayer] [fecha] y el icono de Personalizar al final.
          <div className="flex w-full items-center gap-2 md:w-auto">
            <Segmented
              size="sm"
              value={dayValue}
              onChange={(v) => setSelectedDate(v === "today" ? todayInChile() : yesterday)}
              options={[
                { value: "today", label: "Hoy" },
                { value: "yesterday", label: "Ayer" },
              ]}
            />
            {/* Selector de fecha, para consultar el Dashboard de un dia anterior */}
            <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-gray-100 bg-white px-2.5 py-1.5 text-xs text-brand-gray transition focus-within:border-brand-blue focus-within:ring-4 focus-within:ring-brand-blue/10 md:flex-none md:gap-2 md:rounded-2xl md:px-3.5 md:py-2 md:text-sm">
              <CalendarDays className="h-3.5 w-3.5 flex-shrink-0 md:h-4 md:w-4" strokeWidth={1.75} />
              <input
                type="date"
                value={selectedDate}
                max={todayInChile()}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-xs text-brand-dark outline-none md:flex-none md:text-sm"
              />
            </label>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || loading || chartLoading}
              aria-label="Actualizar"
              title="Actualizar"
              className="inline-flex flex-shrink-0 items-center rounded-xl border border-gray-100 bg-white px-2.5 py-1.5 text-xs font-medium text-brand-gray transition hover:text-brand-dark disabled:cursor-not-allowed disabled:opacity-60 md:rounded-2xl md:px-3 md:py-2 md:text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            {editingLayout && (
              <button type="button" onClick={resetSecs} className="whitespace-nowrap rounded-xl border border-gray-100 bg-white px-2.5 py-1.5 text-xs font-medium text-brand-gray hover:text-brand-dark md:rounded-2xl md:px-3 md:py-2 md:text-sm">
                Restaurar
              </button>
            )}
            {puede("dashboardPersonalizar") && (
            <button
              type="button"
              onClick={() => setEditingLayout((v) => !v)}
              aria-label={editingLayout ? "Terminar de personalizar" : "Personalizar el Dashboard"}
              title="Personalizar"
              className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition md:rounded-2xl md:px-3 md:py-2 md:text-sm ${editingLayout ? "border-brand-blue bg-brand-blue text-white" : "border-gray-100 bg-white text-brand-gray hover:text-brand-dark"}`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span className={editingLayout ? "" : "hidden md:inline"}>{editingLayout ? "Listo" : "Personalizar"}</span>
            </button>
            )}
          </div>
        }
      />

      {/* Sucursal («Ir a Y →») y notas en una sola fila; sin notas solo queda el botoncito «+ Nota» */}
      {isAtLeast("admin") && (
        <div className="flex flex-wrap items-center gap-2">
          <BranchBar />
          <Sec id="notas" className="contents" {...secProps}><NotasCard /></Sec>
        </div>
      )}

      {/* Aviso discreto cuando los correos del mes se estan agotando (administrador y recepcionista) */}
      {isAtLeast("receptionist") && <AvisoCorreos />}
      {effectiveRole === "admin" && <><PopupConfiguracion /><ChecklistInicial /></>}

      {/* Stat Cards: Ventas destacada + 4 metricas */}
      <div className={`grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 ${conVentas ? (conFrecuencia ? "lg:grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))]" : "lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]") : (conFrecuencia ? "lg:grid-cols-5" : "lg:grid-cols-4")}`}>
        {conVentas && (
        <Sec id="ventas" className="col-span-2 lg:col-span-1" {...secProps}>
        <StatCard
          compact
          hero
          labelAction={
            <button type="button" onClick={toggleAmount} title={hideAmount ? "Mostrar monto" : "Ocultar monto"} className="rounded-full p-1 text-white/80 hover:bg-white/20 hover:text-white">
              {hideAmount ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
          label={isToday ? "Ventas hoy" : "Ventas"}
          value={hideAmount ? "$ ••••••" : <AnimatedNumber value={data.stats.ventasHoy} format={formatCurrency} />}
          Icon={Wallet}
          footnote={(data.stats.ventasPendientes || 0) > 0
            ? `${isToday ? "Proyección del día" : "Proyección"}: ${hideAmount ? "$ ••••••" : formatCurrency(data.stats.ventasHoy + (data.stats.ventasPendientes || 0))}`
            : undefined}
          delta={{ value: data.stats.ventasChange, suffix: "vs dia anterior" }}
        />
        </Sec>
        )}
        <Sec id="reservas" {...secProps}>
        <StatCard
          compact
          onInfo={() => abrirInfo("reservas")}
          label={isToday ? "Reservas hoy" : "Reservas"}
          value={<AnimatedNumber value={data.stats.reservasHoy} />}
          Icon={CalendarCheck}
          tone="teal"
          delta={{ value: data.stats.reservasChange }}
        />
        </Sec>
        <Sec id="clientes" {...secProps}>
        <StatCard
          compact
          onInfo={() => abrirInfo("clientes")}
          label="Clientes nuevos"
          value={<AnimatedNumber value={data.stats.clientesNuevos} />}
          Icon={UserPlus}
          tone="green"
          delta={{ value: data.stats.clientesChange }}
        />
        </Sec>
        <Sec id="reagend" {...secProps}>
        <StatCard
          compact
          onInfo={() => abrirInfo("confirmadas")}
          label="Confirmadas"
          value={<AnimatedNumber value={data.stats.reagendamientos} />}
          Icon={RefreshCw}
          tone="violet"
          delta={{ value: data.stats.reagendamientosChange }}
        />
        </Sec>
        <Sec id="cancel" {...secProps}>
        <StatCard
          compact
          onInfo={() => abrirInfo("cancelaciones")}
          label="Cancelaciones"
          value={<AnimatedNumber value={data.stats.cancelaciones} />}
          Icon={CalendarX}
          tone="red"
          delta={{ value: data.stats.cancelacionesChange, invert: true }}
        />
        </Sec>
        {conFrecuencia && <Sec id="frecuencia" className="empty:hidden" {...secProps}><FrecuenciaCard fecha={selectedDate} /></Sec>}
      </div>

      {/* Novedades de la semana: qué funcionó, qué empeoró y alertas (solo admin; si no hay nada que decir, no aparece) */}
      {isAtLeast("admin") && puede("reportesAvanzados") && (!ramaActiva || ramaActiva.principal) && <Sec id="novedades" className="empty:hidden" {...secProps}><NovedadesCard /></Sec>}

      {/* Cumpleanos del mes (solo admin; no se muestra si no hay) */}
      {isAtLeast("admin") && puede("avisosCaja") && <Sec id="problemas" className="empty:hidden" {...secProps}><ProblemReportsCard /></Sec>}
      {isAtLeast("admin") && puede("reglaReserva") && <Sec id="reglaReservas" className="empty:hidden" {...secProps}><BookingRuleCard /></Sec>}
      {isAtLeast("admin") && puede("inventario") && <Sec id="insumos" className="empty:hidden" {...secProps}><SupplyRequestsCard tenantId={tenant?.id} /></Sec>}
      {isAtLeast("admin") && <Sec id="cumples" className="empty:hidden" {...secProps}><BirthdaysCard tenantId={tenant?.id} /></Sec>}

      {conVentas && <Sec id="grafico" {...secProps}>
      <SalesChart
        data={data.chartData || []}
        range={chartRange}
        onRangeChange={(r) => { setChartRange(r); writeLS("dashboard_chart_range", r); }}
        total={data.chartTotal || 0}
        growth={data.chartGrowth || 0}
        loading={chartLoading}
        hideAmount={hideAmount}
        onToggleHide={toggleAmount}
      />
      </Sec>}

      {/* Desglose del período. En computador: a la izquierda «Ventas por profesional»; a la derecha, bajo «Medios de pago», el
          stock bajo y lo más vendido (llenan el espacio que antes quedaba vacío). En el celular todo va en una sola columna, en el mismo orden. */}
      {conVentas && (() => {
        const hayPro = (data.ventasPorProfesional?.length || 0) > 1;
        const hayMedios = (data.ventasPorMedio?.length || 0) > 0;
        const tarjetas = (
          <>
            {puede("inventario") && <Sec id="stockBajo" {...secProps}>
              <ProductCarousel title="Stock bajo" icon={<PackageX className="h-4 w-4" />} emptyMessage="Todo el inventario esta dentro de su stock minimo." items={lowStockItems} />
            </Sec>}
            {puede("inventario") && <Sec id="masVendidos" {...secProps}>
              <ProductCarousel title="Mas vendidos (ultimos 30 dias)" icon={<ShoppingBag className="h-4 w-4" />} emptyMessage="Sin ventas de productos en este periodo." items={topProductItems} />
            </Sec>}
          </>
        );
        return (
          <div className={`grid grid-cols-1 gap-3 md:gap-6 lg:items-start ${hayPro ? "lg:grid-cols-2" : "lg:grid-cols-1"}`}>
            {hayPro && <Sec id="porProfesional" {...secProps}><VentasPorProfesional data={data.ventasPorProfesional!} total={data.chartTotal} /></Sec>}
            <div className="space-y-3 md:space-y-6">
              {hayMedios && <Sec id="mediosPago" {...secProps}><MediosDePago data={data.ventasPorMedio!} /></Sec>}
              {hayPro ? tarjetas : <div className="grid grid-cols-1 gap-3 md:gap-6 lg:grid-cols-2">{tarjetas}</div>}
            </div>
          </div>
        );
      })()}

      {/* Main content: Agenda + Top Services */}
      <div className={`grid grid-cols-1 gap-3 md:gap-6 ${conVentas ? "lg:grid-cols-5" : "lg:grid-cols-1"}`}>
        {/* Agenda del dia elegido (por defecto, hoy) */}
        <Sec id="agenda" className={conVentas ? "lg:col-span-3" : ""} {...secProps}>
        <Panel
          className="lg:col-span-3"
          title={isToday ? "Agenda de hoy" : "Agenda de ese dia"}
          subtitle={data.todayAppointments.length > 0 ? `${data.todayAppointments.length} cita${data.todayAppointments.length > 1 ? "s" : ""}` : undefined}
          action={
            <Link href="/dashboard/calendario" className="text-xs font-semibold text-brand-blue hover:underline">
              Ver agenda completa →
            </Link>
          }
        >
          {data.todayAppointments.length === 0 ? (
            <EmptyState
              icon={EmptyIcons.agendaEmpty}
              title={isToday ? "No hay citas agendadas para hoy" : "No hay citas agendadas para ese dia"}
              description="Cuando se agende una cita aparecera aqui."
            />
          ) : (
            <div className="relative space-y-2">
              {data.todayAppointments.map((appt) => {
                const time = appt.start_time?.match(/(\d{2}:\d{2})/)?.[1] || "";
                const serviceName = appt.services?.map((sv: any) => sv.service?.name).join(" + ") || "Servicio";
                const badge = statusBadge[appt.status];
                return (
                  <div
                    key={appt.id}
                    className="group flex items-center gap-3 rounded-2xl border border-transparent p-2 transition-colors md:gap-4 md:p-3 hover:border-brand-blue/20 hover:bg-brand-blue/[0.04]"
                  >
                    <span className="w-[58px] flex-shrink-0 rounded-xl bg-brand-blue/10 py-1.5 text-center text-sm font-bold text-brand-blue tabular-nums">
                      {time}
                    </span>
                    <div className="h-9 w-1 flex-shrink-0 rounded-full bg-gradient-to-b from-brand-blue to-emerald-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-brand-dark">{serviceName}</p>
                      <p className="truncate text-xs text-brand-gray">
                        {appt.client?.name || "Cliente"} · {appt.barber?.name}
                      </p>
                    </div>
                    {badge && (
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${badge.cls}`}>{badge.label}</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
        </Sec>

        {/* Top Servicios */}
        {conVentas && <Sec id="topServicios" className="lg:col-span-2" {...secProps}>
        <Panel
          className="lg:col-span-2"
          title="Top servicios"
          action={
            <Link href="/dashboard/reportes" className="text-xs font-semibold text-brand-blue hover:underline">
              Ver cierre →
            </Link>
          }
        >
          {data.topServices.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-gray">Sin datos aun</p>
          ) : (
            <div className="space-y-3 md:space-y-4">
              {data.topServices.map((svc, i) => (
                <div key={svc.name}>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          i === 0 ? "bg-brand-blue text-white shadow-md shadow-brand-blue/30" : "bg-brand-blue/10 text-brand-blue"
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span className="truncate text-sm font-medium text-brand-dark">{svc.name}</span>
                    </div>
                    <span className="text-sm font-bold text-brand-dark tabular-nums">{svc.count}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-blue to-emerald-500 transition-all duration-700"
                      style={{ width: `${Math.max((svc.count / maxServiceCount) * 100, 6)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
        </Sec>}
      </div>
      {/* Frase de negocios (solo admin): franja discreta al final */}
      {isAtLeast("admin") && <Sec id="frase" {...secProps}><BusinessQuoteNote /></Sec>}
      <MetricInfo info={metricInfo} onClose={() => setMetricInfo(null)} />
    </div>
  );
}
