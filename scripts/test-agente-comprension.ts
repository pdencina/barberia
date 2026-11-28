// Paso de comprensión antes de responder. Ejecutar: npx tsx scripts/test-agente-comprension.ts
import assert from "node:assert/strict";
import { leerDecision, sistemaComprension } from "../src/lib/agente/comprension";
const j = (o: object) => JSON.stringify(o);
assert.deepEqual(leerDecision(j({ decision: "preguntar", pregunta: "¿Quieres reservar una hora o cambiar la que tienes?" }), 0), { tipo: "preguntar", pregunta: "¿Quieres reservar una hora o cambiar la que tienes?" });
assert.equal(leerDecision(j({ decision: "preguntar", pregunta: "¿Te sirve a las 15:00?" }), 0).tipo, "seguir", "sin datos inventados");
assert.equal(leerDecision(j({ decision: "preguntar", pregunta: "Cuéntame más." }), 0).tipo, "seguir");
assert.equal(leerDecision(j({ decision: "preguntar", pregunta: "¿Qué necesitas?", resumen: "no queda claro" }), 2).tipo, "persona", "no pregunta sin fin");
assert.deepEqual(leerDecision(j({ decision: "persona", resumen: "Reclama un cobro doble." }), 0), { tipo: "persona", resumen: "Reclama un cobro doble." });
for (const s of [null, "x", "{}", j({ decision: "otra" }), j({ decision: "persona" })]) assert.equal(leerDecision(s, 0).tipo, "seguir");
assert.ok(sistemaComprension("CTX").includes("CTX"));
console.log("comprensión: OK");
