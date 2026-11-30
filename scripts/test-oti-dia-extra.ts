import assert from "node:assert/strict";
import { entenderDiaExtra } from "../src/lib/oti/dia-extra";
import { entenderBloqueo } from "../src/lib/oti/bloqueo";

const hoy = "2026-11-30"; // lunes
const eq = [{ id: "a", name: "Camila Rojas" }, { id: "b", name: "Pedro Soto" }];
const e = (t: string) => entenderDiaExtra(t, hoy, eq, "a");
let n = 0;
const si = (t: string, f: string | null) => { const r = e(t); assert.ok(r, `no entendió: ${t}`); assert.equal(r!.fecha, f, t); n++; return r!; };
const no = (t: string) => { assert.equal(e(t), null, `no debía entender: ${t}`); n++; };

si("necesito agendar para el domingo 6", "2026-12-06");
si("no me deja agendar el domingo 6", "2026-12-06");
si("quiero agendar este domingo", "2026-12-06");
si("abre el domingo 13", "2026-12-13");
si("abrir el domingo 13 de diciembre", "2026-12-13");
si("habilita el 6/12", "2026-12-06");
si("necesito horario extra el sábado 5", "2026-12-05");
si("por extra horario necesito agendar el domingo 6 de diciembre", "2026-12-06");
si("como agendo el domingo si no trabajo ese dia pero quiero atender", "2026-12-06");
si("necesito agregar un día extra", null);
si("abre mi agenda el domingo", "2026-12-06");
const r = si("abre el domingo 6 para Camila de 10 a 2", "2026-12-06");
assert.deepEqual([r.profesionales, r.desde, r.hasta], [["a"], "10:00", "14:00"]);
const r2 = si("pedro va a atender el domingo 6 desde las 11:30 hasta las 18:00", "2026-12-06");
assert.deepEqual([r2.profesionales, r2.desde, r2.hasta], [["b"], "11:30", "18:00"]);
assert.deepEqual(si("abrimos todos el domingo 6", "2026-12-06").profesionales, ["a", "b"]);
no("cierra el domingo 6");
no("no voy a atender el domingo");
no("abrir la caja");
no("agendar una cita");
no("¿cuánto vendimos el domingo?");
no("agendar un cliente mañana");
// El bloqueo respeta el número del día.
const b = entenderBloqueo("cierra el domingo 13 a Pedro", hoy, eq);
assert.ok(b && b.ok && b.desde === "2026-12-13");
const b2 = entenderBloqueo("cierra el domingo a Pedro", hoy, eq);
assert.ok(b2 && b2.ok && b2.desde === "2026-12-06");
console.log(`OK (${n + 2} casos)`);
