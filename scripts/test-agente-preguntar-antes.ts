// Ejecutar: npx tsx scripts/test-agente-preguntar-antes.ts
import assert from "node:assert/strict";
import { leerDecision } from "../src/lib/agente/comprension";
assert.deepEqual(leerDecision('{"decision":"preguntar","pregunta":"¿Buscas precios, una hora o el curso?"}', 0), { tipo: "preguntar", pregunta: "¿Buscas precios, una hora o el curso?" });
assert.equal(leerDecision('{"decision":"preguntar","pregunta":"¿Más?","resumen":"no se entiende"}', 2).tipo, "persona");
console.log("preguntar antes: OK");
