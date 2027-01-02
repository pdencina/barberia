import { fetchAllRows } from "@/lib/accounting";
import { isLedgerEnabled } from "@/lib/ledger";
import { splitProductSales } from "@/lib/product-split";
import { fetchAbonosNetos } from "@/lib/abono-neto";
import { prepaidColumnAvailable } from "@/lib/abonos-mes";
import { esNegocioDeUnaPersona } from "@/lib/negocio-una-persona";
import type { FilaMes } from "@/lib/billetera";
import { loadRateSteps, rateOn, fechaDeChile } from "@/lib/commission-rates";
import { impuestoDe, impuestoPorVenta, leerConfigImpuesto } from "@/lib/impuesto-auto";

const mesChile = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit" }).format(new Date(iso)).slice(0, 7);
export const sumarMeses = (ym: string, d: number) => { const [y, m] = ym.split("-").map(Number); const t = y * 12 + (m - 1) + d; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };

// Lo que ganó UNA persona en los 12 meses que terminan en `hastaMes` (YYYY-MM), con clientes atendidos y nuevos.
// Es la misma cuenta para «Mi crecimiento» y para el sueldo automático de Mi Billetera. null = sin ventas propias.
export async function ganadoPorMes(sb: any, userId: string, hastaMes: string): Promise<FilaMes[] | null> {
  const { data: me } = await sb.from("profiles").select("work_mode, commission_rate, tenant_id, role").eq("id", userId).maybeSingle();
  if (!me) return null;
  const desde = sumarMeses(hastaMes, -11);
  // Todas las ventas de la persona (ligeras): sirven para el total por mes y para saber cuándo vino cada cliente por primera vez.
  const conAbono = (await prepaidColumnAvailable(sb)) ? ", prepaid_amount" : "";
  const txs = await fetchAllRows<any>(() => sb.from("transactions").select(`id, total, created_at, client_id, payment_method${conAbono}`)
    .eq("barber_id", userId).eq("type", "income").eq("status", "completed"));
  // Dueño que atiende solo: sus abonos online (lo que llega, sin la comisión de Mercado Pago) también son ingreso del mes en que se pagaron.
  const tenantId = (me as any).tenant_id || null;
  const soloDueno = (me as any).role === "admin" && (await esNegocioDeUnaPersona(sb, tenantId));
  const abonos = soloDueno ? await fetchAbonosNetos(sb, tenantId, `${desde}-01T00:00:00Z`).catch(() => []) : [];
  if (txs.length === 0 && abonos.length === 0) return null;

  const enVentana = txs.filter((t) => mesChile(t.created_at) >= desde);
  const modo = soloDueno ? "rental" : (me as any).work_mode || "commission";
  const rate = Number((me as any).commission_rate) || 40;
  const steps = (await loadRateSteps(sb, [userId])).get(userId);
  const ledgerOn = await isLedgerEnabled(sb, (me as any).tenant_id || null).catch(() => false);
  const split = ledgerOn ? await splitProductSales(sb, enVentana.map((t) => t.id), (me as any).tenant_id).catch(() => new Map()) : new Map();

  // Primera vez de cada cliente con esta persona.
  const primera = new Map<string, string>();
  for (const t of txs) if (t.client_id) { const m = mesChile(t.created_at); if (!primera.has(t.client_id) || m < primera.get(t.client_id)!) primera.set(t.client_id, m); }

  // Impuesto automático del dueño que atiende solo: sirve para saber su ganancia real.
  const cfg = soloDueno ? await leerConfigImpuesto(sb, tenantId) : null;
  const impVentas = cfg?.enabled ? await impuestoPorVenta(sb, cfg, enVentana, mesChile) : null;

  const meses = Array.from({ length: 12 }, (_, i) => sumarMeses(desde, i));
  const filas = meses.map((mes) => {
    const delMes = enVentana.filter((t) => mesChile(t.created_at) === mes);
    let ganado = 0;
    if (modo === "commission") {
      let servicios = 0, cosmeticos = 0;
      for (const t of delMes) { const sp = split.get(t.id); servicios += Math.max(0, Number(t.total) + Math.max(0, Number(t.prepaid_amount) || 0) - (sp?.productTotal || 0)) * (rateOn(steps, fechaDeChile(t.created_at), rate) / 100); cosmeticos += sp?.commission || 0; }
      ganado = Math.round(servicios) + cosmeticos;
    } else ganado = delMes.reduce((s, t) => s + Number(t.total), 0) + abonos.filter((a) => mesChile(a.createdAt) === mes).reduce((s, a) => s + a.neto, 0);
    const clientes = new Set(delMes.filter((t) => t.client_id).map((t) => t.client_id as string));
    const nuevos = Array.from(clientes).filter((c) => primera.get(c) === mes).length;
    const impuesto = cfg?.enabled
      ? delMes.reduce((s, t) => s + (impVentas?.get(t.id) || 0), 0) + abonos.filter((a) => mesChile(a.createdAt) === mes).reduce((s, a) => s + impuestoDe(cfg, a.bruto, mes), 0)
      : 0;
    return { mes, ganado, atendidos: clientes.size, nuevos, impuesto };
  });
  return filas;
}
