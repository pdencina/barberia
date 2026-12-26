// Cobro con tarjeta en la MÁQUINA del local desde el tótem (Mercado Pago Point o TUU).
// Es una copia acotada de lo que hacen /api/mercadopago y /api/tuu del POS (esas rutas piden sesión del equipo y no se tocaron):
// misma resolución de máquina, mismas llamadas a Mercado Pago/TUU y misma regla de oro aprendida con dinero real:
// un error de red o un estado desconocido NUNCA se toma como "rechazado" ni como "pagado": se sigue esperando.

const TUU_BASE_URL = "https://integrations.payment.haulmer.com";

export type Proveedor = "mercadopago" | "tuu";
export interface Terminal { proveedor: Proveedor; device: string; token?: string; apiKey?: string; personal?: boolean; barberId?: string | null }
export type EstadoCobro = "approved" | "rejected" | "cancelled" | "pending";

// Máquina PERSONAL del profesional (la que usa el POS cuando trabaja en arriendo): su propia cuenta de Mercado Pago y su propia máquina.
// Es lo que hace Levels: cada profesional en arriendo cobra en su máquina, así que el tótem manda el cobro a la máquina del profesional de la cita.
async function terminalPersonal(supabase: any, barberId: string): Promise<Terminal | null> {
  const { data: b } = await supabase.from("profiles").select("work_mode, mp_access_token, mp_device_id").eq("id", barberId).maybeSingle();
  if (b?.work_mode === "rental" && b?.mp_access_token && b?.mp_device_id) return { proveedor: "mercadopago", device: b.mp_device_id, token: b.mp_access_token, personal: true, barberId };
  return null;
}

// Máquina del profesional de la cita si es de arriendo y tiene la suya; si no, la del negocio: el proveedor que eligió (tenant_settings.card_payment_provider) y, dentro de él, la máquina de «servicios»,
// luego la «todas» y luego cualquiera activa (mismo orden que el POS). No se usan las máquinas personales de profesionales en arriendo.
export async function resolverTerminal(supabase: any, tenantId: string, barberId?: string | null): Promise<Terminal | null> {
  if (barberId) { const p = await terminalPersonal(supabase, barberId); if (p) return p; }
  const { data: st } = await supabase.from("tenant_settings").select("card_payment_provider, tuu_api_key, mp_access_token, mp_device_id").eq("tenant_id", tenantId).maybeSingle();
  const elige = async (tabla: string, col: string, extra: string) => {
    for (const tipo of ["services", "all", null as string | null]) {
      let q: any = supabase.from(tabla).select(`${col}${extra}`).eq("tenant_id", tenantId).eq("active", true);
      if (tipo) q = q.eq("terminal_type", tipo);
      const { data } = await q.limit(1).maybeSingle();
      if (data?.[col]) return data;
    }
    return null;
  };

  if (st?.card_payment_provider === "tuu") {
    const apiKey = st?.tuu_api_key || process.env.TUU_API_KEY || null;
    const t = await elige("tuu_terminals", "device_serial", "");
    return apiKey && t?.device_serial ? { proveedor: "tuu", device: t.device_serial, apiKey } : null;
  }

  // Mercado Pago: un dispositivo solo se cobra con el token de SU cuenta (el de la máquina o, si no tiene, el global del negocio).
  const global = st?.mp_access_token || null;
  const t = await elige("mp_terminals", "device_id", ", access_token");
  if (t?.device_id && (t.access_token || global)) return { proveedor: "mercadopago", device: t.device_id, token: t.access_token || global };
  if (st?.mp_device_id && global) return { proveedor: "mercadopago", device: st.mp_device_id, token: global };
  // Última opción, igual que el POS: la cuenta y la máquina «de la casa» configuradas en el servidor (MP_DEVICE_ID / MP_ACCESS_TOKEN).
  const casa = await cuentaDeLaCasa(supabase, tenantId);
  if (casa) return { proveedor: "mercadopago", device: casa.device, token: casa.token };
  return null;
}

// La máquina «de la casa» del servidor es UNA sola para toda la plataforma. Para que un negocio no cobre por error en la máquina de otro,
// solo se usa si ese negocio YA la usó antes (hay cobros suyos en mp_payment_intents con ese mismo dispositivo). Es el caso de Levels.
export async function cuentaDeLaCasa(supabase: any, tenantId: string): Promise<{ device: string; token: string } | null> {
  const device = process.env.MP_DEVICE_ID, token = process.env.MP_ACCESS_TOKEN;
  if (!device || !token) return null;
  const { data: equipo } = await supabase.from("profiles").select("id").eq("tenant_id", tenantId).limit(300);
  const ids = (equipo || []).map((e: any) => e.id);
  if (ids.length === 0) return null;
  const { data: uso } = await supabase.from("mp_payment_intents").select("id").eq("device_id", device).in("barber_id", ids).limit(1).maybeSingle();
  return uso ? { device, token } : null;
}

// Proveedor de tarjetas del negocio ("tuu" o "mercadopago"), sin buscar la máquina.
export async function proveedorTarjeta(supabase: any, tenantId: string): Promise<Proveedor> {
  const { data } = await supabase.from("tenant_settings").select("card_payment_provider").eq("tenant_id", tenantId).maybeSingle();
  return data?.card_payment_provider === "tuu" ? "tuu" : "mercadopago";
}

// Manda el cobro a la máquina. Devuelve el id para consultarlo (orden de Mercado Pago o idempotencyKey de TUU).
export async function iniciarCobro(term: Terminal, o: { amount: number; descripcion: string; referencia: string; tarjeta: "debito" | "credito" }): Promise<{ ok: true; externalId: string } | { ok: false; error: string }> {
  const monto = Math.round(o.amount);
  try {
    if (term.proveedor === "tuu") {
      const idempotencyKey = crypto.randomUUID();
      const res = await fetch(`${TUU_BASE_URL}/RemotePayment/v2/Create`, {
        method: "POST",
        headers: { "X-API-Key": term.apiKey!, "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey, amount: monto, device: term.device,
          paymentMethod: o.tarjeta === "credito" ? 1 : 2, // TUU: 1 = crédito, 2 = débito
          dteType: 99, // servicios: boleta exenta, igual que el POS
          description: o.descripcion.slice(0, 28),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.message || data.error || "No se pudo enviar el cobro a la máquina" };
      return { ok: true, externalId: idempotencyKey };
    }

    const idem = `${o.referencia}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const res = await fetch("https://api.mercadopago.com/v1/orders", {
      method: "POST",
      headers: { Authorization: `Bearer ${term.token}`, "Content-Type": "application/json", "X-Idempotency-Key": idem },
      body: JSON.stringify({
        type: "point", external_reference: o.referencia,
        transactions: { payments: [{ amount: String(monto) }] },
        config: { point: { terminal_id: term.device } },
        description: o.descripcion,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = String(data?.errors?.[0]?.message || data?.error || "");
      return { ok: false, error: /already.*queued|queued/i.test(msg) ? "La máquina está ocupada con otro cobro. Intenta en un momento." : "No se pudo enviar el cobro a la máquina" };
    }
    // «Procesar» es lo que despierta la máquina para que pida la tarjeta.
    await fetch(`https://api.mercadopago.com/v1/orders/${data.id}/process`, { method: "POST", headers: { Authorization: `Bearer ${term.token}`, "Content-Type": "application/json" } });
    return { ok: true, externalId: String(data.id) };
  } catch (e: any) {
    return { ok: false, error: "No se pudo comunicar con la máquina" };
  }
}

// Estado del cobro. Solo «approved» confirma un pago; cualquier error o estado raro devuelve «pending» (se sigue esperando).
export async function consultarCobro(term: Terminal, externalId: string): Promise<EstadoCobro> {
  return (await consultarCobroDetalle(term, externalId)).estado;
}

const aNumero = (v: any): number | null => { const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN; return Number.isFinite(n) ? n : null; };

// Busca en un objeto (hasta 4 niveles) un monto cuyo nombre diga «tip» o «propina». Mercado Pago/TUU no documentan claramente dónde viene la
// propina que el cliente agrega en la máquina, así que se busca por nombre y, si no aparece, se deduce de pagado - solicitado.
function buscarPropinaExplicita(o: any, nivel = 0): number | null {
  if (!o || typeof o !== "object" || nivel > 4) return null;
  for (const [k, v] of Object.entries(o)) {
    if (/tip|propina/i.test(k)) {
      const n = aNumero(v);
      if (n !== null && n > 0) return n;
      // «tip» puede venir como objeto ({ amount: 2500 }): se toma su monto.
      if (v && typeof v === "object") for (const c of ["amount", "value", "total"]) { const m = aNumero((v as any)[c]); if (m !== null && m > 0) return m; }
    }
    if (v && typeof v === "object") { const r = buscarPropinaExplicita(v, nivel + 1); if (r !== null) return r; }
  }
  return null;
}

export interface MontosCobro { solicitado: number | null; pagado: number | null; propina: number; detalle: Record<string, any> }

// Puro (se prueba sin red): de la orden de Mercado Pago y, si se pudo leer, del pago asociado, saca lo solicitado, lo realmente pagado y la propina.
export function extraerMontosMp(orden: any, pagoDetalle?: any): MontosCobro {
  const pago = orden?.transactions?.payments?.[0] || {};
  const solicitado = aNumero(pago.amount) ?? aNumero(pagoDetalle?.transaction_amount);
  const candidatos = [aNumero(pago.paid_amount), aNumero(pagoDetalle?.transaction_details?.total_paid_amount)].filter((x): x is number => x !== null && x > 0);
  const pagado = candidatos.length ? Math.max(...candidatos) : solicitado;
  const explicita = buscarPropinaExplicita(pago) ?? buscarPropinaExplicita(pagoDetalle);
  const derivada = solicitado !== null && pagado !== null && pagado > solicitado ? pagado - solicitado : 0;
  // La propina nunca puede ser mayor que el monto cobrado (si lo fuera, el dato no es confiable y se ignora).
  const bruta = explicita ?? derivada;
  const propina = solicitado !== null && bruta > solicitado ? 0 : Math.round(bruta);
  return {
    solicitado: solicitado === null ? null : Math.round(solicitado), pagado: pagado === null ? null : Math.round(pagado), propina,
    // Solo campos de montos y medio de pago (nada del pagador) para poder revisar después qué informó Mercado Pago.
    detalle: {
      orden: { id: orden?.id ?? null, status: orden?.status ?? null, status_detail: orden?.status_detail ?? null },
      pago: { id: pago.id ?? null, status: pago.status ?? null, amount: pago.amount ?? null, paid_amount: pago.paid_amount ?? null, payment_method: pago.payment_method ?? null },
      pagoMp: pagoDetalle ? { transaction_amount: pagoDetalle.transaction_amount ?? null, total_paid_amount: pagoDetalle.transaction_details?.total_paid_amount ?? null, net_received_amount: pagoDetalle.transaction_details?.net_received_amount ?? null, payment_type_id: pagoDetalle.payment_type_id ?? null } : null,
      propinaEncontrada: explicita,
    },
  };
}

// Igual que consultarCobro, y además devuelve el tipo de tarjeta que informó Mercado Pago (debit_card / credit_card) y los montos realmente pagados
// (con la propina que el cliente agregó en la máquina) para registrar bien la venta.
export async function consultarCobroDetalle(term: Terminal, externalId: string): Promise<{ estado: EstadoCobro; tipoPago?: string | null; montos?: MontosCobro }> {
  try {
    if (term.proveedor === "tuu") {
      const res = await fetch(`${TUU_BASE_URL}/RemotePayment/v2/GetPaymentReques/${externalId}`, { headers: { "X-API-Key": term.apiKey! }, cache: "no-store" });
      if (!res.ok) return { estado: "pending" }; // incluye 429 (límite de consultas de TUU): no es un rechazo
      const data: any = await res.json().catch(() => ({}));
      const raw = data.status ?? data.Status ?? data.state ?? data.paymentStatus ?? data.requestStatus;
      const mapa: Record<string, string> = { "2": "cancelled", canceled: "cancelled", cancelled: "cancelled", "4": "rejected", failed: "rejected", "5": "approved", completed: "approved" };
      const estado = (mapa[String(raw)] as EstadoCobro) || "pending";
      // TUU tampoco documenta dónde informa la propina: se busca por nombre y se guarda lo recibido para revisarlo.
      const propina = estado === "approved" ? Math.round(buscarPropinaExplicita(data) ?? 0) : 0;
      return { estado, ...(estado === "approved" ? { montos: { solicitado: null, pagado: null, propina, detalle: { tuu: { status: raw ?? null, propinaEncontrada: propina || null } } } } : {}) };
    }
    const res = await fetch(`https://api.mercadopago.com/v1/orders/${externalId}`, { headers: { Authorization: `Bearer ${term.token}` }, cache: "no-store" });
    if (!res.ok) return { estado: "pending" };
    const data: any = await res.json().catch(() => ({}));
    if (data.status === "processed" || data.status === "closed") {
      const pago = data.transactions?.payments?.[0];
      const p = pago?.status;
      if (p === "approved" || p === "processed") {
        // El pago asociado trae el monto realmente pagado (con propina); si no se puede leer, se usa solo la orden.
        let pagoMp: any = null;
        if (pago?.id) {
          try {
            const r2 = await fetch(`https://api.mercadopago.com/v1/payments/${pago.id}`, { headers: { Authorization: `Bearer ${term.token}` }, cache: "no-store" });
            if (r2.ok) pagoMp = await r2.json().catch(() => null);
          } catch { /* se sigue con la orden */ }
        }
        return { estado: "approved", tipoPago: pago?.payment_method?.type || pagoMp?.payment_type_id || null, montos: extraerMontosMp(data, pagoMp) };
      }
      if (p === "rejected" || p === "cancelled") return { estado: "rejected" };
    } else if (data.status === "expired" || data.status === "cancelled") return { estado: "cancelled" };
    return { estado: "pending" };
  } catch {
    return { estado: "pending" };
  }
}

// Cabeceras para cancelar una orden de Mercado Pago Point. «X-Idempotency-Key» es OBLIGATORIA (sin ella responde 400) y debe ser distinta en cada
// intento (con una fija, repetía la respuesta del primero). «x-allow-cancelable-status» permite cancelar una orden que YA está en la máquina.
export function cabecerasCancelar(token: string, orderId: string, enMaquina = true): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`, "Content-Type": "application/json",
    "X-Idempotency-Key": `cancel-${orderId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...(enMaquina ? { "x-allow-cancelable-status": "at_terminal" } : {}),
  };
}

// Cancela el cobro en la máquina. `remoto` = el proveedor CONFIRMÓ que quedó cancelado. Con la orden ya en la máquina, Mercado Pago responde 202
// («pedido recibido»): todavía no está cancelada, así que `porConfirmar` avisa que hay que volver a consultarla. TUU no ofrece cancelación remota.
export async function cancelarCobro(term: Terminal, externalId: string): Promise<{ remoto: boolean; porConfirmar?: boolean; detalle?: string }> {
  if (term.proveedor === "tuu") return { remoto: false, detalle: "TUU no permite cancelar a distancia" };
  try {
    const res = await fetch(`https://api.mercadopago.com/v1/orders/${externalId}/cancel`, { method: "POST", headers: cabecerasCancelar(term.token!, externalId) });
    if (res.status === 202) return { remoto: false, porConfirmar: true, detalle: "Mercado Pago recibió el pedido y la máquina no lo ha confirmado" };
    if (res.ok) return { remoto: true };
    const data: any = await res.json().catch(() => ({}));
    const err = data?.errors?.[0];
    const msg = `${err?.code || ""} ${err?.message || data?.message || data?.error || ""}`.trim().slice(0, 160);
    // Ya cancelada o vencida: la fila está limpia. («cannot_cancel_order» NO cuenta: la orden sigue viva.)
    if (/already.?(cancel|expired)/i.test(msg)) return { remoto: true };
    return { remoto: false, detalle: `Mercado Pago ${res.status}: ${msg}` };
  } catch (e: any) {
    return { remoto: false, detalle: `sin conexión: ${String(e?.message || e).slice(0, 80)}` };
  }
}

// Cobros abandonados (más de 3 minutos, hasta 30) que pueden seguir en la fila de la máquina y trabar el siguiente. Se intenta cancelarlos;
// si alguno ya se pagó o no se puede cancelar, se deja tal cual (la revisión automática registra la venta si hubo pago).
export async function limpiarAbandonados(supabase: any, term: Terminal, tenantId: string): Promise<void> {
  if (term.proveedor !== "mercadopago") return;
  const { data } = await supabase.from("kiosk_payments").select("id, external_id").eq("tenant_id", tenantId).eq("method", "terminal").eq("device", term.device).eq("status", "pending").not("external_id", "is", null)
    .gte("created_at", new Date(Date.now() - 30 * 60_000).toISOString()).lt("created_at", new Date(Date.now() - 3 * 60_000).toISOString()).limit(3);
  for (const p of (data || []) as any[]) {
    const r = await cerrarCobro(term, p.external_id);
    if (r.resultado === "cancelado" || r.resultado === "rechazado") await supabase.from("kiosk_payments").update({ status: "cancelled" }).eq("id", p.id).eq("status", "pending");
  }
}

/** Intenta cerrar un cobro enviado a la máquina. «cancelado» y «rechazado» son seguros; «pagado» hay que registrarlo; «activo» sigue en la máquina. */
export async function cerrarCobro(term: Terminal, externalId: string): Promise<{ resultado: "cancelado" | "pagado" | "rechazado" | "activo"; det?: Awaited<ReturnType<typeof consultarCobroDetalle>>; motivo?: string }> {
  const antes = await consultarCobroDetalle(term, externalId);
  if (antes.estado === "approved") return { resultado: "pagado", det: antes };
  if (antes.estado === "rejected") return { resultado: "rechazado" };
  if (antes.estado === "cancelled") return { resultado: "cancelado" };
  const intento = await cancelarCobro(term, externalId);
  if (intento.remoto) return { resultado: "cancelado" };
  let despues = await consultarCobroDetalle(term, externalId);
  // Orden que ya estaba en la máquina: se espera unos segundos a que confirme.
  for (let i = 0; intento.porConfirmar && despues.estado === "pending" && i < 4; i++) {
    await new Promise((ok) => setTimeout(ok, 1500));
    despues = await consultarCobroDetalle(term, externalId);
  }
  if (despues.estado === "approved") return { resultado: "pagado", det: despues };
  if (despues.estado === "rejected") return { resultado: "rechazado" };
  return { resultado: despues.estado === "cancelled" ? "cancelado" : "activo", motivo: intento.detalle };
}

// ¿Algún profesional del negocio tiene máquina personal lista? (para avisar en Configuración si hay algo conectado)
export async function hayMaquinaPersonal(supabase: any, tenantId: string): Promise<boolean> {
  const { data } = await supabase.from("profiles").select("id").eq("tenant_id", tenantId).eq("active", true).eq("work_mode", "rental").not("mp_access_token", "is", null).not("mp_device_id", "is", null).limit(1).maybeSingle();
  return !!data;
}

// Tokens de Mercado Pago con los que se puede cobrar/leer un pago del negocio, en orden: el del profesional de la cita (si es de arriendo),
// el de «Cobros online»/terminal del negocio y, por último, los de los demás profesionales en arriendo (para leer un pago sin saber aún de quién es).
export async function tokensMercadoPago(supabase: any, tenantId: string, barberId?: string | null, todos = false): Promise<string[]> {
  const out: string[] = [];
  const agrega = (t: any) => { if (t && !out.includes(t)) out.push(t); };
  if (barberId) { const { data: b } = await supabase.from("profiles").select("work_mode, mp_access_token").eq("id", barberId).maybeSingle(); if (b?.work_mode === "rental") agrega(b.mp_access_token); }
  const { cargarCredencialAbono } = await import("@/lib/deposit");
  agrega((await cargarCredencialAbono(supabase, tenantId)).token);
  agrega((await cuentaDeLaCasa(supabase, tenantId))?.token); // la cuenta «de la casa» (solo si este negocio ya la usa)
  if (todos) {
    const { data } = await supabase.from("profiles").select("mp_access_token").eq("tenant_id", tenantId).eq("work_mode", "rental").not("mp_access_token", "is", null).limit(30);
    for (const r of data || []) agrega(r.mp_access_token);
  }
  return out;
}
