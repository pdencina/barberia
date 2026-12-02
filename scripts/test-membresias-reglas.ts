// npx tsx scripts/test-membresias-reglas.ts
import { AJUSTES_VACIOS, limpiarAjustes } from "../src/lib/membresias";
import { valorUnitario } from "../src/lib/membresias-comision";
import { cupos, puedeMover, tocaCorreo, validarFecha, validarHora, type Contexto } from "../src/lib/membresias-reglas";

let fallas = 0;
const ok = (nombre: string, cond: boolean) => { console.log(`${cond ? "OK " : "FALLA"} ${nombre}`); if (!cond) fallas++; };

const ajustes = limpiarAjustes({ ...AJUSTES_VACIOS, dias: [3, 4, 5], horaDesde: "13:00", horaHasta: "18:00" }) as any;
const base: Contexto = {
  ajustes, kind: "mensual", periodoInicio: "2026-12-01", periodoFin: "2027-01-01", hoy: "2026-12-02",
  servicios: [{ service_id: "corte", role: "principal", quantity: 3, rule: null, choice_group: null, applies_to: "todas" }],
  citas: [],
};
// 2026-12-02 es miércoles.
ok("primera cita miércoles vale", validarFecha(base, "2026-12-02", "corte", "b1") === null);
ok("lunes no vale", !!validarFecha(base, "2026-12-07", "corte", "b1"));
ok("fuera del período", !!validarFecha(base, "2027-01-06", "corte", "b1"));
ok("servicio no incluido", !!validarFecha(base, "2026-12-02", "color", "b1"));
const con1 = { ...base, citas: [{ id: "a", fecha: "2026-12-02", serviceId: "corte", estado: "scheduled", pasada: false }] };
ok("muy pegada (menos de 7 días)", !!validarFecha(con1, "2026-12-04", "corte", "b1"));
ok("a 7 días vale (todas desde ya)", validarFecha(con1, "2026-12-09", "corte", "b1") === null);
ok("a más de 21 días no", !!validarFecha({ ...con1, periodoFin: "2027-02-01" }, "2026-12-30", "corte", "b1"));
const sinTodas = { ...con1, ajustes: { ...ajustes, siguientes: { ...ajustes.siguientes, todasDesdeYa: false } } };
ok("sin 'todas desde ya' no deja agendar la 2.ª", !!validarFecha(sinTodas, "2026-12-09", "corte", "b1"));
const tres = { ...base, citas: ["2026-12-02", "2026-12-09", "2026-12-16"].map((f, i) => ({ id: String(i), fecha: f, serviceId: "corte", estado: "scheduled", pasada: false })) };
ok("cupo agotado (3 de 3)", !!validarFecha(tres, "2026-12-23", "corte", "b1"));
ok("cupos cuenta bien", cupos(tres)[0].quedan === 0);
ok("mover una existente no cuenta cupo", validarFecha(tres, "2026-12-24", "corte", "b1", "2") === null);
ok("hora 12:30 fuera", !!validarHora(ajustes, "12:30"));
ok("hora 13:00 dentro", validarHora(ajustes, "13:00") === null);
ok("hora 18:00 fuera", !!validarHora(ajustes, "18:00"));
ok("mover con 50 h vale (48 por defecto)", puedeMover(ajustes, 50) === null);
ok("mover con 10 h no", !!puedeMover(ajustes, 10));
const visitada = { ...base, hoy: "2026-12-09", citas: [{ id: "a", fecha: "2026-12-02", serviceId: "corte", estado: "completed", pasada: true }] };
ok("correo a los 7 días", tocaCorreo(visitada, null) === "2026-12-02");
ok("correo no se repite", tocaCorreo(visitada, "2026-12-02") === null);
ok("correo no antes de 7 días", tocaCorreo({ ...visitada, hoy: "2026-12-05" }, null) === null);
ok("profesional no incluido", !!validarFecha({ ...base, ajustes: { ...ajustes, profesionalIds: ["b2"] } }, "2026-12-02", "corte", "b1"));
ok("prepago 6 meses suma cupos", cupos({ ...base, kind: "prepago" }, 6)[0].total === 18);

// Valor unitario con los números del PDF de Estudio Levels (Plus: 3 cortes con cejas a $19.000 normal).
const snap = { servicios: [{ service_id: "corte", role: "principal", quantity: 3, rule: null, choice_group: null, applies_to: "todas", price: 19000 }, { service_id: "cejas", role: "extra", quantity: 1, rule: "cada_sesion", choice_group: null, applies_to: "todas", price: 3000 }] };
ok("Plus mensual: $15.490 por visita", valorUnitario({ price: 46470, price_kind: "mensual", months: 1, plan_snapshot: snap }, "corte") === 15490);
ok("Plus prepago 6 meses: $14.990 por visita", valorUnitario({ price: 269820, price_kind: "prepago", months: 6, plan_snapshot: snap }, "corte") === 14990);
const dos = { servicios: [{ service_id: "corte", role: "principal", quantity: 2, applies_to: "todas", price: 12000 }, { service_id: "barba", role: "principal", quantity: 1, applies_to: "todas", price: 8000 }] };
const u1 = valorUnitario({ price: 25000, price_kind: "mensual", months: 1, plan_snapshot: dos }, "corte"), u2 = valorUnitario({ price: 25000, price_kind: "mensual", months: 1, plan_snapshot: dos }, "barba");
ok("reparte en proporción al precio normal", u1 === 9375 && u2 === 6250 && 2 * u1 + u2 === 25000);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
