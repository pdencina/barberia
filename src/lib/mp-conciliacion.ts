import { createAdminSupabase } from "@/lib/supabase/server";

// Conciliación con Mercado Pago: lee los pagos APROBADOS que llegaron a cada cuenta de Mercado Pago
// del negocio (la del negocio, la de cada datáfono y la de cada profesional con datáfono propio) en un
// día, y los cruza con las ventas registradas. Lo que llegó a Mercado Pago y no tiene venta es un
// "pago sin registrar": la plata entró pero re-booking no lo sabe (p. ej. se cobró directo en la máquina).
// Las llaves NUNCA salen de este archivo: solo se usan para consultar a Mercado Pago.

export type PagoSinRegistrar = {
  id: string;
  monto: number;
  fecha: string; // ISO (hora real)
  medio: string; // credit_card | debit_card | account_money | ...
  tarjeta: string | null; // últimos 4
  cuenta: string; // "Negocio" o nombre del profesional
  barberId: string | null;
  descripcion: string | null;
};

export type ResultadoConciliacion = {
  fecha: string;
  cuentas: { cuenta: string; ok: boolean; pagos: number; error?: string }[];
  totalMp: number;
  pagosMp: number;
  sinRegistrar: PagoSinRegistrar[];
  ignorados: number;
  faltaMigracion?: boolean;
};

const VENTANA_MS = 40 * 60 * 1000; // una venta y su pago no deberían separarse más de 40 minutos
const TIPOS_EXCLUIDOS = new Set(["recurring_payment", "account_fund", "money_transfer", "investment", "cellphone_recharge"]);

function offsetChile(fecha: string): string {
  // "-03:00" en verano, "-04:00" en invierno, sin valores fijos.
  const d = new Date(`${fecha}T12:00:00Z`);
  const part = new Intl.DateTimeFormat("en-US", { timeZone: "America/Santiago", timeZoneName: "longOffset" })
    .formatToParts(d).find((p) => p.type === "timeZoneName")?.value || "GMT-03:00";
  const m = part.match(/GMT([+-]\d{2}:\d{2})/);
  return m ? m[1] : "-03:00";
}

async function buscarPagos(token: string, desde: string, hasta: string): Promise<any[]> {
  const out: any[] = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const url = `https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=asc&range=date_created` +
      `&begin_date=${encodeURIComponent(desde)}&end_date=${encodeURIComponent(hasta)}&status=approved&limit=100&offset=${offset}`;
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j?.message || `Mercado Pago respondió ${r.status}`);
    }
    const j = await r.json();
    const res = Array.isArray(j?.results) ? j.results : [];
    out.push(...res);
    if (res.length < 100) break;
  }
  return out;
}

export async function conciliarDia(tenantId: string, fecha: string): Promise<ResultadoConciliacion> {
  const sb = createAdminSupabase();
  const off = offsetChile(fecha);
  const desde = `${fecha}T00:00:00.000${off}`;
  const hasta = `${fecha}T23:59:59.999${off}`;

  // 1. Cuentas de Mercado Pago del negocio (sin repetir llaves).
  const cuentas: { cuenta: string; token: string; barberId: string | null }[] = [];
  const vistos = new Set<string>();
  const agregar = (cuenta: string, token: string | null | undefined, barberId: string | null) => {
    // Solo llaves reales de Mercado Pago (hay perfiles con valores de relleno que MP rechaza).
    if (!token || !/^(APP_USR|TEST)-/.test(token) || vistos.has(token)) return;
    vistos.add(token);
    cuentas.push({ cuenta, token, barberId });
  };
  const { data: ts } = await sb.from("tenant_settings").select("mp_access_token").eq("tenant_id", tenantId).maybeSingle();
  agregar("Negocio", ts?.mp_access_token, null);
  const { data: terms } = await sb.from("mp_terminals").select("name, access_token").eq("tenant_id", tenantId).eq("active", true);
  for (const t of terms || []) agregar(`Datáfono ${(t as any).name || ""}`.trim(), (t as any).access_token, null);
  const { data: pros } = await sb.from("profiles").select("id, name, work_mode, mp_access_token").eq("tenant_id", tenantId).not("mp_access_token", "is", null);
  for (const p of pros || []) agregar(p.name || "Profesional", (p as any).mp_access_token, p.id);

  // Cuenta principal del local: si el negocio no tiene llave propia ni datafonos configurados, el cobro usa
  // la cuenta de respaldo del servidor (MP_ACCESS_TOKEN, ver /api/mercadopago). Se incluye solo si algun
  // profesional SIN llave propia de este negocio cobro por datafono en los ultimos 60 dias.
  if (!ts?.mp_access_token && (terms || []).length === 0 && process.env.MP_ACCESS_TOKEN) {
    const conLlave = new Set((pros || []).filter((p: any) => p.work_mode === "rental" && /^(APP_USR|TEST)-/.test(p.mp_access_token || "")).map((p: any) => p.id));
    const { data: equipo } = await sb.from("profiles").select("id").eq("tenant_id", tenantId);
    const sinLlave = (equipo || []).map((p: any) => p.id).filter((id: string) => !conLlave.has(id));
    if (sinLlave.length > 0) {
      const { data: usos } = await sb.from("mp_payment_intents").select("id").in("barber_id", sinLlave)
        .gte("created_at", new Date(Date.now() - 60 * 864e5).toISOString()).limit(1);
      if ((usos || []).length > 0) agregar("Cuenta principal del local", process.env.MP_ACCESS_TOKEN, null);
    }
  }

  // 2. Pagos aprobados en Mercado Pago ese día.
  const resumen: ResultadoConciliacion["cuentas"] = [];
  const pagos: (PagoSinRegistrar & { t: number })[] = [];
  const idsVistos = new Set<string>();
  for (const c of cuentas) {
    try {
      const lista = await buscarPagos(c.token, desde, hasta);
      let n = 0;
      for (const p of lista) {
        const id = String(p.id);
        if (idsVistos.has(id)) continue;
        if (TIPOS_EXCLUIDOS.has(p.operation_type)) continue;
        const esDatafono = String(p.point_of_interaction?.type || "").toUpperCase() === "POINT" || !!p.pos_id
          || ["credit_card", "debit_card", "prepaid_card"].includes(p.payment_type_id) && !!p.card?.last_four_digits && p.operation_type === "pos_payment";
        if (!esDatafono) continue;
        const monto = Math.round(Number(p.transaction_amount) || 0);
        if (monto <= 0) continue;
        idsVistos.add(id);
        n++;
        const f = p.date_approved || p.date_created;
        pagos.push({
          id, monto, fecha: f, t: new Date(f).getTime(),
          medio: p.payment_type_id || "", tarjeta: p.card?.last_four_digits || null,
          cuenta: c.cuenta, barberId: c.barberId, descripcion: p.description || null,
        });
      }
      resumen.push({ cuenta: c.cuenta, ok: true, pagos: n });
    } catch (e: any) {
      resumen.push({ cuenta: c.cuenta, ok: false, pagos: 0, error: e?.message || "Error" });
    }
  }

  // 3. Ventas registradas (con margen de un día por la ventana de tiempo) y abonos de citas.
  const ini = new Date(new Date(desde).getTime() - VENTANA_MS).toISOString();
  const fin = new Date(new Date(hasta).getTime() + VENTANA_MS).toISOString();
  // OJO: si esta consulta falla, TODO saldria "sin registrar". Por eso las partes de pago se piden aparte
  // (columna payment_method) y un error se informa en vez de callarse.
  const { data: txsRaw, error: txErr } = await sb.from("transactions")
    .select("id, total, tip_amount, barber_id, payment_method, created_at")
    .eq("tenant_id", tenantId).eq("type", "income").gte("created_at", ini).lte("created_at", fin).limit(5000);
  if (txErr) throw new Error(`No se pudieron leer las ventas: ${txErr.message}`);
  const txIds = (txsRaw || []).map((t: any) => t.id);
  const partesPorTx = new Map<string, { method: string; amount: number }[]>();
  for (let i = 0; i < txIds.length; i += 200) {
    const { data: tp } = await sb.from("transaction_payments").select("transaction_id, payment_method, amount").in("transaction_id", txIds.slice(i, i + 200));
    for (const r of (tp || []) as any[]) {
      const arr = partesPorTx.get(r.transaction_id) || [];
      arr.push({ method: r.payment_method, amount: r.amount });
      partesPorTx.set(r.transaction_id, arr);
    }
  }
  const txs = (txsRaw || []).map((t: any) => ({ ...t, transaction_payments: partesPorTx.get(t.id) || [] }));

  type Cand = { key: string; montos: number[]; t: number; barberId: string | null };
  const cands: Cand[] = [];
  for (const tx of (txs || []) as any[]) {
    const total = Math.round(Number(tx.total) || 0);
    const tip = Math.round(Number(tx.tip_amount) || 0);
    const t = new Date(tx.created_at).getTime();
    const partes = Array.isArray(tx.transaction_payments) ? tx.transaction_payments : [];
    const tarjetas = partes.filter((p: any) => p.method === "debit_card" || p.method === "credit_card");
    if (tarjetas.length > 0) {
      tarjetas.forEach((p: any, i: number) => {
        const a = Math.round(Number(p.amount) || 0);
        cands.push({ key: `${tx.id}:${i}`, montos: [a, a + tip], t, barberId: tx.barber_id });
      });
    } else {
      cands.push({ key: tx.id, montos: [total, total + tip], t, barberId: tx.barber_id });
    }
  }

  // Pagos ya conocidos por id (abonos de reserva, membresías) o marcados antes (ignorados/registrados).
  const ids = pagos.map((p) => p.id);
  const conocidos = new Set<string>();
  let ignorados = 0;
  let faltaMigracion = false;
  if (ids.length > 0) {
    const { data: dep } = await sb.from("appointments").select("deposit_payment_id").eq("tenant_id", tenantId).in("deposit_payment_id", ids);
    for (const d of dep || []) conocidos.add(String((d as any).deposit_payment_id));
    const { data: mem } = await sb.from("membership_payments").select("mp_payment_id").eq("tenant_id", tenantId).in("mp_payment_id", ids);
    for (const m of mem || []) conocidos.add(String((m as any).mp_payment_id));
    const { data: marcas, error } = await sb.from("mp_conciliacion_marcas").select("mp_payment_id, accion").eq("tenant_id", tenantId).in("mp_payment_id", ids);
    if (error) faltaMigracion = true;
    for (const m of marcas || []) {
      conocidos.add(String((m as any).mp_payment_id));
      if ((m as any).accion === "ignorado") ignorados++;
    }
  }

  // 4. Cruce uno a uno: mismo monto, hora cercana; primero las del mismo profesional.
  const usados = new Set<string>();
  const sinRegistrar: PagoSinRegistrar[] = [];
  for (const p of pagos.sort((a, b) => a.t - b.t)) {
    if (conocidos.has(p.id)) continue;
    const posibles = cands
      .filter((c) => !usados.has(c.key) && c.montos.includes(p.monto) && Math.abs(c.t - p.t) <= VENTANA_MS)
      .sort((a, b) => {
        const pa = p.barberId && a.barberId === p.barberId ? 0 : 1;
        const pb = p.barberId && b.barberId === p.barberId ? 0 : 1;
        return pa - pb || Math.abs(a.t - p.t) - Math.abs(b.t - p.t);
      });
    if (posibles[0]) { usados.add(posibles[0].key); continue; }
    const { t: _t, ...resto } = p;
    sinRegistrar.push(resto);
  }

  return {
    fecha, cuentas: resumen,
    totalMp: pagos.reduce((s, p) => s + p.monto, 0), pagosMp: pagos.length,
    sinRegistrar, ignorados, ...(faltaMigracion ? { faltaMigracion } : {}),
  };
}
