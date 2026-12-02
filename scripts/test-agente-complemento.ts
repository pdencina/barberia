// npx tsx scripts/test-agente-complemento.ts — agente incluido en Pro+, complemento en Basic/Starter.
import assert from "node:assert/strict";
import { negocioPermite } from "../src/lib/plan-access";
import { ASISTENTES, mensualAsistente } from "../src/lib/asistente-whatsapp";
for (const p of ["pro", "enterprise"]) assert.ok(negocioPermite({ plan: p }, "agenteWhatsapp"), p);
for (const p of ["basic", "starter", "lite"]) assert.ok(!negocioPermite({ plan: p }, "agenteWhatsapp"), p);
assert.ok(negocioPermite({ plan: "basic", agente_complemento: true }, "agenteWhatsapp"));
assert.ok(!negocioPermite({ plan: "basic", agente_complemento: true }, "caja"), "el complemento solo abre el agente");
assert.equal(ASISTENTES.agente.neto, 16490);
assert.equal(mensualAsistente("agente"), 19623);
assert.equal(ASISTENTES.wa130.neto, 9990); assert.equal(ASISTENTES.wa350.neto, 15000);
console.log("OK complemento agente");
