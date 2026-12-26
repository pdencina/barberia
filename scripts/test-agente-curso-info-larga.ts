// Caso real del 26 dic. Ejecutar: npx tsx scripts/test-agente-curso-info-larga.ts
import assert from "node:assert/strict";
import { pideInfoCursoGeneral } from "../src/lib/agente/menu";
for (const t of ["Hola, quiero información sobre el curso de barbería", "buenas tardes, me gustaría tener más información del curso de barbería", "quiero info del curso"]) assert.ok(pideInfoCursoGeneral(t), t);
for (const t of ["cuanto vale el curso", "hola, quiero info de la fecha del curso"]) assert.equal(pideInfoCursoGeneral(t), false, t);
console.log("curso info larga: OK");
