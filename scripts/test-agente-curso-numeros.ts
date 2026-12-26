// Casos reales del 26 dic. Ejecutar: npx tsx scripts/test-agente-curso-numeros.ts
import assert from "node:assert/strict";
import { esNumeroEnCurso } from "../src/lib/agente/curso";
import { responderAviso, tipoDeAviso, estaAfuera } from "../src/lib/agente/aviso-cliente";
async function main() {
  for (const t of ["4", " 4 ", "6.", "12"]) assert.ok(esNumeroEnCurso(t), t);
  for (const t of ["2", "1", "valor", "son 4 cuotas?"]) assert.equal(esNumeroEnCurso(t), false, t);
  assert.equal(tipoDeAviso("hola, ya llegamos al lugar"), "camino");
  assert.match((await responderAviso("hola, ya llegamos al lugar", "2026-12-26", "56900000000"))!, /vamos de inmediato/);
  for (const t of ["hola, ya llegamos al lugar", "estoy afuera", "no me abren la puerta"]) assert.ok(estaAfuera(t), t);
  for (const t of ["voy en camino", "llego en 5 minutos"]) assert.equal(estaAfuera(t), false, t);
  console.log("curso y llegada: OK");
}
main();
