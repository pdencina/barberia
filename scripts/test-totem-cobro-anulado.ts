// El caso real del 27/11: la máquina no deja cancelar y termina cobrando. Mercado Pago simulado, sin base de datos.
import assert from "node:assert/strict";
const Module = require("node:module");
const original = Module._load;
let ventas: any[] = [], avisos: string[] = [], yaCobrada = false;
const filas: any[] = [];
Module._load = function (name: string, ...args: any[]) {
  if (name === "@/lib/totem-pago") return { confirmarPagoTotem: async (_s: any, kp: any, monto: number) => { const f = filas.find((x) => x.id === kp.id); if (f.status === "paid") return false; f.status = "paid"; f.transaction_id = "tx-" + kp.id; ventas.push({ id: f.transaction_id, monto }); return true; } };
  if (name === "@/lib/totem-citas") return { citasYaCobradas: async (_s: any, _t: string, c: any[]) => new Set(yaCobrada ? [c[0].id] : []) };
  if (name === "@/lib/totem-producto") return { barberDeCobroProductos: () => null };
  if (name === "@/lib/notify") return { notify: async (n: any) => { avisos.push(n.title); } };
  if (name === "@/lib/totem-terminal") { const real = original.call(this, require.resolve("../src/lib/totem-terminal"), ...args); return { ...real, resolverTerminal: async () => ({ proveedor: "mercadopago", device: "d", token: "t" }) }; }
  return original.call(this, name, ...args);
};
let orden: any = { status: "at_terminal" };
let cancelaOk = false;
global.fetch = (async (u: any) => {
  const url = String(u);
  if (url.endsWith("/cancel")) { if (cancelaOk) orden = { status: "cancelled" }; return new Response("{}", { status: cancelaOk ? 200 : 409 }); }
  if (url.includes("/v1/orders/")) return new Response(JSON.stringify(orden), { status: 200 });
  return new Response("{}", { status: 404 });
}) as any;
const pagada = { status: "processed", transactions: { payments: [{ id: "p", status: "processed", amount: "18000", paid_amount: "19800", payment_method: { type: "debit_card" } }] } };
const transacciones: any[] = [];
const db = { from(tabla: string) { const f: any[] = []; let cambio: any = null; const q: any = {
  select: () => q, eq: (k: string, v: any) => { f.push([k, v]); return q; }, neq: () => q, in: () => q, not: () => q, gte: () => q, lte: () => q, order: () => q,
  update: (v: any) => { cambio = v; return q; },
  limit: async () => ({ data: filas.filter((x) => ["pending", "cancelled", "failed"].includes(x.status)).map((x) => ({ ...x })), error: null }),
  maybeSingle: async () => { if (tabla === "appointments") return { data: { id: "a", client_id: "c", date: "2026-11-27", barber_id: "b" } }; const x = filas.find((r) => r.id === f.find((y) => y[0] === "id")?.[1]); if (cambio && x) Object.assign(x, cambio); return { data: x }; },
  then: (ok: any) => { if (cambio) { if (tabla === "transactions") transacciones.push(cambio); else { const x = filas.find((r) => r.id === f.find((y) => y[0] === "id")?.[1]); if (x) Object.assign(x, cambio); } } return Promise.resolve({ error: null }).then(ok); },
}; return q; } };
const { cerrarCobro } = require("../src/lib/totem-terminal");
const { conciliarCobrosTotem } = require("../src/lib/totem-conciliar");
(async () => {
  const term = { proveedor: "mercadopago", device: "d", token: "t" };
  assert.equal((await cerrarCobro(term, "o")).resultado, "activo"); console.log("OK la máquina ya está cobrando: NO se da por cancelado");
  cancelaOk = true; assert.equal((await cerrarCobro(term, "o")).resultado, "cancelado"); console.log("OK cancelación confirmada por Mercado Pago");
  orden = pagada; assert.equal((await cerrarCobro(term, "o")).resultado, "pagado"); console.log("OK si ya pagó, se informa como pagado");
  filas.push({ id: "k1", tenant_id: "t", appointment_id: "a", method: "terminal", provider: "mercadopago", external_id: "o", status: "cancelled", amount: 18000, created_at: "2026-11-27T20:35:04Z" });
  let r = await conciliarCobrosTotem(db);
  assert.equal(r.registrados, 1); assert.equal(ventas[0].monto, 19800); assert.equal(transacciones[0].created_at, "2026-11-27T20:35:04Z"); console.log("OK un cobro «cancelado» que sí se pagó se registra con su fecha");
  r = await conciliarCobrosTotem(db); assert.equal(r.registrados, 0); assert.equal(ventas.length, 1); console.log("OK no se registra dos veces");
  yaCobrada = true; filas.push({ id: "k2", tenant_id: "t", appointment_id: "a", method: "terminal", provider: "mercadopago", external_id: "o2", status: "pending", amount: 18000, created_at: "2026-11-27T20:36:00Z" });
  r = await conciliarCobrosTotem(db); assert.equal(r.porRevisar, 1); assert.equal(ventas.length, 1); assert.ok(avisos[0].includes("doble")); console.log("OK si ya había venta, avisa posible cobro doble y no duplica");
  orden = { status: "expired" }; filas.push({ id: "k3", tenant_id: "t", appointment_id: "a", method: "terminal", provider: "mercadopago", external_id: "o3", status: "cancelled", amount: 18000, created_at: "2026-11-27T20:37:00Z" });
  r = await conciliarCobrosTotem(db); assert.equal(r.registrados + r.porRevisar, 0); console.log("OK un cobro no pagado no genera venta");
  console.log("TODO OK: cobro anulado en el tótem");
})().catch((e) => { console.error("FALLA", e.message); process.exit(1); });
