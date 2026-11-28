// El agente cancela solo cuando cumple el plazo. Ejecutar: npx tsx scripts/test-agente-cancelar-chat.ts
import assert from "node:assert/strict";
import { pideCancelar, cancelarPorChat, ofrecerCancelar, type CitaCancelable } from "../src/lib/agente/cancelar-chat";

const cita = (inicio: string, extra: Partial<CitaCancelable> = {}): CitaCancelable => ({ id: inicio, inicio, nombre: "Max", profesional: "Nicolás", conAbono: false, ...extra });
const armar = (l: CitaCancelable[], ok = true) => { const hechas: string[] = []; return { hechas, ops: { citas: async () => l, cancelar: async (c: CitaCancelable) => { if (ok) hechas.push(c.id); return ok; } } }; };
async function main() {
  for (const t of ["Hola, cancelar por favor", "cancelar", "Deseo cancelar amigo, por favor", "quiero cancelar mi hora", "cancela la cita porfa", "buenas necesito anular mi reserva", "cancelar 2"]) assert.ok(pideCancelar(t), t);
  for (const t of ["puedo cancelar?", "cómo cancelo", "quiero cancelar el abono", "no quiero cancelar", "ya cancelé", "cancelar con tarjeta", "quiero cancelar y reagendar para el lunes", "hola"]) assert.equal(pideCancelar(t), null, t);
  const ahora = "2026-11-28T15:43";
  let a = armar([cita("2026-12-05T06:00:00+00:00")]);
  assert.match((await cancelarPorChat(null, ahora, a.ops)).texto, /Cancelé tu hora/); assert.equal(a.hechas.length, 1);
  a = armar([cita("2026-11-28T17:00")]);
  let r = await cancelarPorChat(null, ahora, a.ops); assert.ok(r.avisar && /menos de 3 horas/.test(r.texto)); assert.equal(a.hechas.length, 0);
  a = armar([cita("2026-12-05T06:00", { conAbono: true })]); assert.ok((await cancelarPorChat(null, ahora, a.ops)).avisar); assert.equal(a.hechas.length, 0);
  a = armar([cita("2026-12-01T10:00"), cita("2026-12-05T06:00")]);
  assert.match((await cancelarPorChat(null, ahora, a.ops)).texto, /cancelar 1/); assert.equal(a.hechas.length, 0);
  await cancelarPorChat(2, ahora, a.ops); assert.deepEqual(a.hechas, ["2026-12-05T06:00"]);
  assert.ok((await cancelarPorChat(null, ahora, armar([]).ops)).avisar);
  assert.ok((await cancelarPorChat(null, ahora, armar([cita("2026-12-05T06:00")], false).ops)).avisar);
  assert.match((await ofrecerCancelar(ahora, armar([cita("2026-12-05T06:00")]).ops))!, /responde \*cancelar\*/);
  assert.equal(await ofrecerCancelar(ahora, armar([cita("2026-11-28T16:00")]).ops), null);
  console.log("cancelar por chat: OK");
}
main();
