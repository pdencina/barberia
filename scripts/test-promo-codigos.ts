// npx tsx scripts/test-promo-codigos.ts — sin base de datos ni Mercado Pago (todo simulado).
import assert from "node:assert/strict";
import { mensualAsistente, montoAsistente } from "../src/lib/asistente-whatsapp";
import { aplicarPromo, codigoDePromo, evaluarPromo, montoPromo } from "../src/lib/promo-codigos";

assert.equal(codigoDePromo("nicolas levels"), "Nicolas-Levels");
assert.equal(codigoDePromo(" LOOKYESTUDIO "), "lookyestudio");
assert.equal(codigoDePromo("looky"), null);
assert.equal(codigoDePromo(""), null);
const antes = new Date("2026-12-05T23:00:00-03:00"), despues = new Date("2026-12-06T00:00:01-03:00");
assert.ok(evaluarPromo("oscar-aburto", "pro", "monthly", antes).ok);
assert.ok(!evaluarPromo("oscar-aburto", "pro", "monthly", despues).ok);
assert.ok(!evaluarPromo("oscar-aburto", "lite", "monthly", antes).ok);
assert.ok(!evaluarPromo("oscar-aburto", "pro", "annual", antes).ok);
assert.equal(montoPromo(51158), 40926);

(async () => {
  const hecho = [] as string[];
  const repo = { marcarPausa: async (_: string, r: Date) => void hecho.push(`pausa hasta ${r.toISOString().slice(0, 10)}`), marcarReanudada: async () => void hecho.push("reanudada"), cerrar: async () => void hecho.push("cerrado") };
  const mp = { pausar: async () => { hecho.push("pausar"); return true; }, reanudar: async () => { hecho.push("reanudar"); return true; }, cambiarMonto: async (_: string, m: number) => { hecho.push(`monto ${m}`); return true; } };
  const nuevo = { id: "c", fullAmount: 51158, pausedAt: null, resumeAt: null, resumedAt: null };
  const pausado = { ...nuevo, pausedAt: "2027-01-02T00:00:00Z", resumeAt: "2027-02-07T00:00:00Z" };
  const segundo = new Date("2027-01-02T00:00:00Z");
  const base = { canje: nuevo, segundoCobro: segundo, esCobroNuevo: true, preapprovalId: "p", precioNormal: 51158, ahora: segundo };
  await aplicarPromo({ ...base, cobros: 1, segundoCobro: null }, repo, mp);
  assert.equal(hecho.length, 0); // el primer mes siempre se paga
  await aplicarPromo({ ...base, cobros: 2 }, repo, mp);
  assert.deepEqual(hecho.splice(0), ["pausar", "pausa hasta 2027-02-07"]);
  await aplicarPromo({ ...base, canje: pausado, cobros: 2, esCobroNuevo: false, ahora: new Date("2027-02-03T00:00:00Z") }, repo, mp);
  assert.equal(hecho.length, 0); // sigue pausada en la fecha del mes 3
  await aplicarPromo({ ...base, canje: pausado, cobros: 2, esCobroNuevo: false, ahora: new Date("2027-02-07T12:00:00Z") }, repo, mp);
  assert.deepEqual(hecho.splice(0), ["reanudar", "reanudada"]);
  const ok = await aplicarPromo({ ...base, canje: { ...pausado, resumedAt: "x" }, cobros: 3, ahora: new Date("2027-03-02T00:00:00Z") }, repo, mp);
  assert.deepEqual(hecho.splice(0), ["monto 51158", "cerrado"]);
  assert.equal(ok.avisos.length, 0);
  const pronto = await aplicarPromo({ ...base, canje: { ...pausado, resumedAt: "x" }, cobros: 3, ahora: new Date("2027-02-07T13:00:00Z") }, repo, mp);
  assert.equal(pronto.avisos.length, 1); // cobró al reanudar: se avisa
  const tarde = await aplicarPromo({ ...base, cobros: 2, ahora: new Date("2027-02-03T00:00:00Z") }, repo, mp);
  assert.equal(tarde.avisos.length, 1);
  // Con asistente: sin pausa; mes 3 se cobra solo el asistente.
  hecho.splice(0);
  const conAsist = { ...nuevo, discountAmount: 40926, addonAmount: 11888 };
  for (const n of [1, 2, 3, 4]) await aplicarPromo({ ...base, canje: conAsist, precioNormal: 63046, cobros: n }, repo, mp);
  assert.deepEqual(hecho, ["monto 11888", `monto ${40926 + 11888}`, "monto 63046", "cerrado"]);
  assert.deepEqual([mensualAsistente("wa130"), mensualAsistente("wa350"), montoAsistente("wa130", "annual"), mensualAsistente("otro")], [11888, 17850, 142656, 0]);
  console.log("OK códigos de promoción");
})().catch((e) => { console.error(e); process.exit(1); });
