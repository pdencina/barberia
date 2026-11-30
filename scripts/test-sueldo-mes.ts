// npx tsx scripts/test-sueldo-mes.ts
import assert from "node:assert/strict";
import { sueldoDelMes } from "../src/lib/billetera";

assert.deepEqual(sueldoDelMes(900000, 2137000, 500000), { salary: 900000, origen: "manual" });
assert.deepEqual(sueldoDelMes(0, 2137000, null), { salary: 0, origen: "manual" });
assert.deepEqual(sueldoDelMes(null, 2137000, 500000), { salary: 2137000, origen: "sistema" });
assert.deepEqual(sueldoDelMes(null, 0, 500000), { salary: 500000, origen: "anterior" });
assert.deepEqual(sueldoDelMes(null, null, null), { salary: 0, origen: null });
console.log("OK sueldo del mes");
