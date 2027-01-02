// Un horario que termina antes de empezar no se puede guardar. Correr: npx tsx scripts/test-horario-rango.ts
import assert from "node:assert/strict";
import { rangoValido } from "../src/lib/hora-fin";

assert.equal(rangoValido("06:00", "05:00"), false); // el caso real del 2 ene 2027
assert.equal(rangoValido("10:00", "10:00"), false);
assert.equal(rangoValido("09:00:00", "17:00:00"), true);
assert.equal(rangoValido("06:00", "00:00"), true); // hasta medianoche
assert.equal(rangoValido("00:00", "10:00"), true);
assert.equal(rangoValido("", "10:00"), false);
console.log("OK: rango de horarios");
