// npx tsx scripts/test-diseno-agenda.ts
import assert from "node:assert/strict";
import { normalizarDiseno, TEMAS } from "../src/lib/diseno-agenda";

assert.deepEqual(normalizarDiseno(null), { tema: "clasico", opacidad: 30, movimiento: true });
assert.deepEqual(normalizarDiseno({ tema: "navidad" }), { tema: "navidad", opacidad: 60, movimiento: true });
assert.deepEqual(normalizarDiseno({ tema: "navidad", opacidad: 500, movimiento: false }), { tema: "navidad", opacidad: 100, movimiento: false });
assert.equal(normalizarDiseno({ tema: "navidad", opacidad: 1 }).opacidad, 10);
assert.equal(normalizarDiseno({ tema: "no-existe" }).tema, "clasico");
assert.equal(new Set(TEMAS.map((t) => t.id)).size, TEMAS.length);
assert.ok(TEMAS.every((t) => t.id === "clasico" || (t.piezas.length > 0 && (!t.cae || t.piezas.some((p) => p.tipo === t.cae)))));
console.log("OK diseño de agenda");
