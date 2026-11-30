// npx tsx scripts/test-abono-neto.ts — sin base de datos ni Mercado Pago (todo simulado).
import assert from "node:assert/strict";
import { fetchAbonosNetos, netoDePago, totalAbonos } from "../src/lib/abono-neto";

const filas = [
  { id: "1", payment_id: "111", appointment_id: "a", amount: 10000, created_at: "2026-11-10T10:00:00Z", net_amount: null as number | null },
  { id: "2", payment_id: "222", appointment_id: "b", amount: 10000, created_at: "2026-11-11T10:00:00Z", net_amount: 9692 },
  { id: "3", payment_id: "333", appointment_id: null, amount: 500, created_at: "2026-11-12T10:00:00Z", net_amount: null as number | null },
];
const guardados: Array<{ net_amount: number }> = [];
const sb = {
  from(tabla: string) {
    const q: any = {
      select: () => q, eq: () => q, gte: () => q, lt: () => q, order: () => q,
      range: async (a: number) => ({ data: a === 0 ? filas.map((f) => ({ ...f })) : [], error: null }),
      update: (v: { net_amount: number }) => { guardados.push(v); return q; },
      maybeSingle: async () => ({ data: tabla === "tenant_settings" ? { mp_access_token: "token-de-mentira" } : null, error: null }),
    };
    return q;
  },
};

(async () => {
  assert.equal(netoDePago({ status: "approved", transaction_details: { net_received_amount: 9692 } }, 10000), 9692);
  assert.equal(netoDePago({ status: "refunded", transaction_details: { net_received_amount: 9692 } }, 10000), null);
  assert.equal(netoDePago({ status: "approved", transaction_details: { net_received_amount: 20000 } }, 10000), null);
  assert.equal(netoDePago({}, 10000), null);

  const consultados: string[] = [];
  globalThis.fetch = (async (url: string) => {
    consultados.push(String(url).split("/").pop()!);
    if (String(url).endsWith("/111")) return { ok: true, json: async () => ({ status: "approved", transaction_details: { net_received_amount: 9692 } }) };
    return { ok: false, json: async () => ({}) }; // el 333 falla: queda con el monto completo y marcado
  }) as any;

  const l = await fetchAbonosNetos(sb, "negocio", "2026-11-01T00:00:00Z");
  assert.deepEqual(consultados.sort(), ["111", "333"]); // el que ya tenía neto no se vuelve a preguntar
  assert.deepEqual(guardados, [{ net_amount: 9692 }]);
  assert.deepEqual(totalAbonos(l), { bruto: 20500, neto: 19884, comision: 616, sinNeto: 1, cantidad: 3 });
  console.log("OK abonos netos");
})().catch((e) => { console.error(e); process.exit(1); });
