import { abonoOfrecible, elegirAbonos } from "../src/lib/abonos-disponibles";
let bad = 0;
const eq = (n: string, g: unknown, w: unknown) => { if (JSON.stringify(g) !== JSON.stringify(w)) { bad++; console.log("FALLA", n, g, "esperaba", w); } else console.log("ok", n); };
// Caso Looky (30 nov / 16 dic): dos abonos de $10.000 de la misma clienta.
const hoy = "cita-30-nov";
eq("el abono de la cita que se cobra cuenta", abonoOfrecible({ citaId: hoy, citaEstado: "confirmed" }, hoy), true);
eq("el abono de una cita futura vigente NO se descuenta", abonoOfrecible({ citaId: "cita-16-dic", citaEstado: "confirmed" }, hoy), false);
eq("cita futura agendada NO", abonoOfrecible({ citaId: "cita-16-dic", citaEstado: "scheduled" }, hoy), false);
eq("cita futura en curso NO", abonoOfrecible({ citaId: "x", citaEstado: "in_progress" }, hoy), false);
eq("abono de cita cancelada queda libre", abonoOfrecible({ citaId: "vieja", citaEstado: "cancelled" }, hoy), true);
eq("abono de cita ya atendida NO", abonoOfrecible({ citaId: "vieja", citaEstado: "completed" }, hoy), false);
eq("abono de cita que no llego NO", abonoOfrecible({ citaId: "vieja", citaEstado: "no_show" }, hoy), false);
eq("cita borrada: abono libre", abonoOfrecible({ citaId: "borrada", citaEstado: null }, hoy), true);
eq("sin cita asociada", abonoOfrecible({ citaId: null, citaEstado: null }, hoy), true);
eq("cobrando sin cita elegida: la futura NO", abonoOfrecible({ citaId: "cita-16-dic", citaEstado: "confirmed" }, null), false);
const l = [{ paymentId: "a", monto: 10000, citaId: hoy, fecha: "2026-11-26", citaEstado: "confirmed" }, { paymentId: "b", monto: 10000, citaId: "cita-16-dic", fecha: "2026-11-30", citaEstado: "confirmed" }].filter((a) => abonoOfrecible(a, hoy));
eq("a la cita de $31.000 solo se le descuenta $10.000", elegirAbonos(l, 31000).monto, 10000);
process.exit(bad ? 1 : 0);
