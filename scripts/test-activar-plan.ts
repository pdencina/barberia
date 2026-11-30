// npx tsx scripts/test-activar-plan.ts — sin base de datos ni Mercado Pago (todo simulado).
import assert from "node:assert/strict";
import { aplicarActivacion, leerRefActivacion, puedeActivar, refActivacion } from "../src/lib/plan-activation";
import { pasoDeCorte } from "../src/lib/corte-cancelados";

const id = "21b51bcd-c294-428d-8f9a-b6b2c121a729";
const r = { periodo: "annual" as const, subscriptionId: id, plan: "pro", profesionales: 6 };
assert.deepEqual(leerRefActivacion(refActivacion(r)), r);
assert.equal(leerRefActivacion(refActivacion({ ...r, periodo: "monthly" }))!.periodo, "monthly");
for (const mala of [id, `reactivate:${id}`, `activar:x:${id}:pro:6`, `activar:a:${id}:pro:0`, "", null]) assert.equal(leerRefActivacion(mala), null);

assert.ok(puedeActivar({ status: "trial", plan: "pro" }));
assert.ok(puedeActivar({ status: "active", plan: "lite" }));
assert.ok(puedeActivar({ status: "cancelled", plan: "basic" }));
assert.ok(!puedeActivar({ status: "active", plan: "pro" }));
assert.ok(!puedeActivar({ status: "past_due", plan: "pro" }));
assert.ok(!puedeActivar({ status: "trial", plan: "basic" }, "enterprise"));
assert.ok(!puedeActivar(null));

const hoy = new Date("2026-11-30T12:00:00Z");
const dia = (n: number) => new Date(hoy.getTime() + n * 86400000).toISOString();
assert.equal(pasoDeCorte({ current_period_end: dia(10), grace_until: null }, hoy).paso, "nada");
assert.deepEqual(pasoDeCorte({ current_period_end: dia(2), grace_until: null }, hoy), { paso: "avisar", corte: new Date(dia(3)) });
assert.deepEqual(pasoDeCorte({ current_period_end: dia(-20), grace_until: null }, hoy), { paso: "avisar", corte: new Date(dia(3)) }); // vencido sin aviso: 3 días
assert.equal(pasoDeCorte({ current_period_end: dia(-20), grace_until: dia(1) }, hoy).paso, "nada");
assert.equal(pasoDeCorte({ current_period_end: dia(-20), grace_until: dia(-1) }, hoy).paso, "suspender");
assert.equal(pasoDeCorte({ current_period_end: null, grace_until: null }, hoy).paso, "nada");

// Activar desde Lite: el período parte hoy (no conserva el vencimiento a 10 años) y repetir el aviso mensual no hace nada.
const cambios: Record<string, any> = {};
const sb = (sub: any) => ({
  from(tabla: string) {
    const q: any = {
      select: () => q, eq: () => q,
      maybeSingle: async () => ({ data: sub }),
      single: async () => ({ data: { max_branches: 1 } }),
      update: (v: any) => { cambios[tabla] = v; return { eq: async () => ({ error: null }) }; },
    };
    return q;
  },
});
(async () => {
  await aplicarActivacion(sb({ id, tenant_id: "t", mp_preapproval_id: null }), r, { preapprovalId: null, monto: 571085, accessToken: "x" });
  const dias = (new Date(cambios.subscriptions.current_period_end).getTime() - Date.now()) / 86400000;
  assert.ok(dias > 364 && dias < 366);
  assert.deepEqual([cambios.subscriptions.plan, cambios.subscriptions.billing_period, cambios.tenants.max_professionals, cambios.tenants.status], ["pro", "annual", 6, "active"]);
  assert.equal(await aplicarActivacion(sb({ id, tenant_id: "t", mp_preapproval_id: "abc" }), { ...r, periodo: "monthly" }, { preapprovalId: "abc", monto: 1, accessToken: "x" }), null);
  console.log("OK activar plan y corte de cancelados");
})().catch((e) => { console.error(e); process.exit(1); });
