import assert from "node:assert";
import { completarBloqueo, entenderBloqueo } from "../src/lib/oti/bloqueo";

const eq = [{ id: "1", name: "Javier García" }, { id: "2", name: "David Soto" }, { id: "3", name: "Recepción Ana", atiende: false }];
const r = (t: string) => entenderBloqueo(t, "2026-12-23", eq, "3");
const ids = (t: string) => { const x = r(t); assert.ok(x && x.ok, t); return x.todos?.map((m) => m.id).join() ?? x.profesional.id; };

for (const t of ["cierra a todos los barberos mañana", "cierra la agenda de los barberos el 25 de diciembre", "cierra las agendas el 31 de diciembre", "bloquea a todo el equipo del 24 al 26 de diciembre"]) assert.strictEqual(ids(t), "1,2", t);
assert.strictEqual(ids("cierra a todos los barberos menos Javier mañana"), "2");
assert.strictEqual(ids("cierra la agenda de Javier mañana"), "1");
const sinFecha = r("cierra a todos los barberos"); assert.ok(sinFecha && !sinFecha.ok && sinFecha.falta === "fecha");
const conHora = r("cierra a todos los barberos mañana desde las 18:00"); assert.ok(conHora && !conHora.ok && conHora.falta === "horas");
assert.strictEqual(r("cierra la caja de todos los barberos"), null);
const c = (p: string, x: string) => completarBloqueo(p, x, "2026-12-23", eq, "3")?.pedido;
const a = c("cierra la agenda mañana", "todos"); assert.ok(a && a.ok && a.todos?.length === 2);
const b = c("cierra la agenda mañana", "Javier"); assert.ok(b && b.ok && b.profesional.id === "1");
const d = c("cierra a todos los barberos", "el viernes"); assert.ok(d && d.ok && d.todos?.length === 2);
assert.strictEqual(completarBloqueo("cierra mañana", "cuánto vendí hoy", "2026-12-23", eq, "3"), null);
assert.strictEqual(completarBloqueo("cierra mañana", "gracias", "2026-12-23", eq, "3"), null);
console.log("OK");
