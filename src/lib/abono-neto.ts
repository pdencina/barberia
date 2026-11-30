import { fetchAllRows } from "@/lib/accounting";
import { cargarCredencialAbono } from "@/lib/deposit";

// Abonos online aprobados con el monto que REALMENTE llega a la cuenta (Mercado Pago descuenta su comisión).
// El neto lo informa Mercado Pago por cada pago; se guarda (migración 189) para no preguntarlo de nuevo.
// Si no se puede saber (sin credencial, Mercado Pago caído), se usa el monto completo y se avisa con `sinNeto`.

export interface AbonoNeto { paymentId: string; appointmentId: string | null; createdAt: string; bruto: number; neto: number; sinNeto: boolean }

/** Neto de un pago según la respuesta de Mercado Pago, o null si no es un dato confiable. Puro. */
export function netoDePago(pago: any, bruto: number): number | null {
  const n = Math.round(Number(pago?.transaction_details?.net_received_amount));
  return pago?.status === "approved" && Number.isFinite(n) && n > 0 && n <= bruto ? n : null;
}

export const totalAbonos = (l: AbonoNeto[]) => l.reduce(
  (t, a) => ({ bruto: t.bruto + a.bruto, neto: t.neto + a.neto, comision: t.comision + (a.bruto - a.neto), sinNeto: t.sinNeto + (a.sinNeto ? 1 : 0), cantidad: t.cantidad + 1 }),
  { bruto: 0, neto: 0, comision: 0, sinNeto: 0, cantidad: 0 },
);

export async function fetchAbonosNetos(sb: any, tenantId: string, desdeIso: string, hastaIso?: string): Promise<AbonoNeto[]> {
  const leer = (cols: string) => fetchAllRows<any>(() => {
    let q = sb.from("booking_deposits").select(cols).eq("tenant_id", tenantId).eq("status", "approved").gte("created_at", desdeIso);
    if (hastaIso) q = q.lt("created_at", hastaIso);
    return q;
  });
  const base = "id, payment_id, appointment_id, amount, created_at";
  let filas: any[] = [];
  let hayColumna = true;
  try { filas = await leer(`${base}, net_amount`); }
  catch { hayColumna = false; try { filas = await leer(base); } catch { return []; } } // sin la migración 131 no hay abonos

  const faltan = filas.filter((f) => !(Number(f.net_amount) > 0) && /^\d+$/.test(String(f.payment_id)));
  if (faltan.length) {
    const { token } = await cargarCredencialAbono(sb, tenantId).catch(() => ({ token: null }));
    const tope = Date.now() + 8000; // la pantalla nunca queda esperando: lo que falte se completa en la próxima visita
    for (let i = 0; token && i < faltan.length && Date.now() < tope; i += 6) {
      await Promise.all(faltan.slice(i, i + 6).map(async (f) => {
        try {
          const r = await fetch(`https://api.mercadopago.com/v1/payments/${f.payment_id}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000), cache: "no-store" });
          if (!r.ok) return;
          const n = netoDePago(await r.json(), Math.round(Number(f.amount) || 0));
          if (n === null) return;
          f.net_amount = n;
          if (hayColumna) await sb.from("booking_deposits").update({ net_amount: n }).eq("id", f.id).eq("tenant_id", tenantId);
        } catch { /* se reintenta en la próxima visita */ }
      }));
    }
  }

  return filas.map((f) => {
    const bruto = Math.max(0, Math.round(Number(f.amount) || 0));
    const n = Number(f.net_amount) > 0 ? Math.round(Number(f.net_amount)) : null;
    return { paymentId: String(f.payment_id), appointmentId: f.appointment_id || null, createdAt: f.created_at, bruto, neto: n ?? bruto, sinNeto: n === null };
  });
}
