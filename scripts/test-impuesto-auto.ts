// npx tsx scripts/test-impuesto-auto.ts — sin base de datos.
import assert from "node:assert/strict";
import { baseGravada, desgloseBoleta, impuestoDe, normalizarConfig, tasaDe } from "../src/lib/impuesto-auto";

const c = normalizarConfig({ enabled: true, kind: "retencion", rates: { "2026": "15.25", "2027": 16, "malo": 3, "2028": 90 }, cash: false, receipt: true });
assert.deepEqual(c.rates, { "2026": 15.25, "2027": 16 });
assert.equal(tasaDe(c, "2026-11"), 15.25);
assert.equal(tasaDe(c, "2027-01"), 16);
assert.equal(tasaDe(c, "2029-01"), 16);
assert.equal(tasaDe(c, "2025-12"), 0);
assert.equal(impuestoDe(c, 10000, "2026-11"), 1525);
assert.equal(impuestoDe({ ...c, enabled: false }, 10000, "2026-11"), 0);
assert.equal(impuestoDe({ ...c, kind: "iva", rates: { "2026": 19 } }, 11900, "2026-11"), 1900);
assert.equal(baseGravada(c, { total: 10000, paymentMethod: "cash" }), 0);
assert.equal(baseGravada(c, { total: 10000, paymentMethod: "mixed", efectivoMixto: 3000 }), 7000);
assert.equal(baseGravada({ ...c, cash: true }, { total: 10000, paymentMethod: "cash" }), 10000);
assert.equal(baseGravada(c, { total: 5000, prepaid: 5000, paymentMethod: "cash" }, true), 5000);
assert.deepEqual(desgloseBoleta(c, { total: 10000, paymentMethod: "transfer" }, "2026-11"), [["Valor del servicio", 10000], ["Retención boleta de honorarios 15,25 %", -1525], ["Líquido", 8475]]);
assert.equal(desgloseBoleta(c, { total: 10000, paymentMethod: "cash" }, "2026-11"), null);
assert.equal(desgloseBoleta({ ...c, receipt: false }, { total: 10000, paymentMethod: "transfer" }, "2026-11"), null);
assert.equal(normalizarConfig(null).enabled, false);
console.log("OK impuesto automático");
