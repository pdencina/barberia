// npx tsx scripts/test-promo-codigos.ts — sin base de datos ni Mercado Pago (todo simulado).
import assert from "node:assert/strict";
import { aplicarPromo, codigoDePromo, evaluarPromo, montoPromo } from "../src/lib/promo-codigos";

assert.equal(codigoDePromo("nicolas levels"), "Nicolas-Levels");
assert.equal(codigoDePromo(" LOOKYESTUDIO "), "lookyestudio");
assert.equal(codigoDePromo("looky"), null);
assert.equal(codigoDePromo(""), null);
const antes = new Date("2026-12-05T23:00:00-03:00"), despues = new Date("2026-12-06T00:00:01-03:00");
assert.ok(evaluarPromo("oscar-aburto", "pro", "monthly", antes).ok);
assert.ok(!evaluarPromo("oscar-aburto", "pro", "monthly", despues).ok);
assert.ok(!evaluarPromo("oscar-aburto", "lite", "monthly", antes).ok);
assert.ok(!evaluarPromo("oscar-aburto", "pro", "annual", antes).ok);
assert.equal(montoPromo(51158), 40926);

(async () => {
  const hecho = [] as string[];
  const repo = { marcarCobroGratis: async () => void hecho.push("marca"), marcarReembolsado: async () => void hecho.push("devuelto"), cerrar: async () => void hecho.push("cerrado") };
  const mp = { reembolsar: async (_: string, m: number) => { hecho.push(`reembolso ${m}`); return true; }, cambiarMonto: async (_: string, m: number) => { hecho.push(`monto ${m}`); return true; } };
  const canje = { id: "c", fullAmount: 51158, discountAmount: 40926, freePaymentId: null, refunded: false };
  const base = { canje, preapprovalId: "p", precioNormal: 51158 };
  for (const n of [1, 2, 3]) await aplicarPromo({ ...base, cobros: n, cobro: { paymentId: "1", monto: 40926 } }, repo, mp);
  assert.equal(hecho.length, 0); // el primer mes (y hasta el 3.º) siempre se paga
  await aplicarPromo({ ...base, cobros: 4, cobro: { paymentId: "4", monto: 40926 } }, repo, mp);
  assert.deepEqual(hecho, ["marca", "reembolso 40926", "devuelto", "monto 51158", "cerrado"]);
  // Si subió de plan, solo se devuelve el valor del mes contratado con el código.
  hecho.splice(0);
  await aplicarPromo({ ...base, precioNormal: 80000, cobros: 4, cobro: { paymentId: "4", monto: 80000 } }, repo, mp);
  assert.ok(hecho.includes("reembolso 40926") && hecho.includes("monto 80000"));
  // Si el reembolso falla no se cierra, para reintentarlo.
  hecho.splice(0);
  const r = await aplicarPromo({ ...base, cobros: 4, cobro: { paymentId: "4", monto: 40926 } }, repo, { ...mp, reembolsar: async () => false });
  assert.ok(!r.cerrado && r.avisos.length === 1 && !hecho.includes("cerrado"));
  console.log("OK códigos de promoción");
})().catch((e) => { console.error(e); process.exit(1); });
