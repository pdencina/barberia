// Aprender por WhatsApp. Ejecutar: npx tsx scripts/test-agente-aprender-whatsapp.ts
import assert from "node:assert/strict";
import { manejarAprendizaje, botonesDeAprender, esBotonDeAprender, type OperacionesAprender, type ItemAprender } from "../src/lib/agente/aprender-whatsapp";
import { horaDeAprender } from "../src/lib/agente/aprender-diario";

async function main() {
  let items: ItemAprender[] = []; const saber: any[] = []; let n = 0;
  const ops: OperacionesAprender = {
    generar: async () => [{ tema: "Sillas", ejemplo: "tienen sillas para niños", pregunta: "¿Tienen sillas para niños?", propuesta: "", claves: ["sillas para niños"] }, { tema: "Aviso", ejemplo: "me avisan si hay antes", pregunta: "¿Avisan si se desocupa antes?", propuesta: "Escríbenos el mismo día y te confirmamos.", claves: ["si se desocupa antes"] }],
    pendientes: async () => items,
    crear: async (p) => { items = p.map((x) => ({ numero: ++n, tema: x.tema, ejemplo: x.ejemplo, pregunta: x.pregunta, respuesta: x.propuesta || null, claves: x.claves })); return true; },
    responder: async (num, respuesta, claves) => { items = items.map((i) => (i.numero === num ? { ...i, respuesta, claves } : i)); },
    clavesPara: async () => ["silla para niño"],
    guardarSaber: async (a) => { saber.push(a); return true; },
    borrar: async (num) => { items = items.filter((i) => i.numero !== num); },
  };
  const ids = (t: string) => (botonesDeAprender(t) ?? []).map((b) => b.id);
  for (const t of ["hola", "1: sí", "reporte", "guardar", "R: algo largo"]) if (t !== "R: algo largo") assert.equal(await manejarAprendizaje(t, ops), null, t);
  let r = (await manejarAprendizaje("aprender", ops))!; assert.deepEqual(ids(r), ["ap_saltar_1"], r);
  r = (await manejarAprendizaje("R: Sí, tenemos un alzador para niños.", ops))!; assert.deepEqual(ids(r), ["ap_guardar_1", "ap_saltar_1"]); assert.equal(saber.length, 0, "no guarda sin confirmar");
  r = (await manejarAprendizaje("ap_guardar_1", ops))!; assert.equal(saber.length, 1); assert.deepEqual(ids(r), ["ap_guardar_2", "ap_saltar_2"], r);
  assert.match((await manejarAprendizaje("ap_guardar_1", ops))!, /ya se resolvió/); assert.equal(saber.length, 1);
  r = (await manejarAprendizaje("saltar", ops))!; assert.match(r, /No quedan/); assert.equal(ids(r).length, 0);
  assert.ok(esBotonDeAprender("ap_saltar_3") && !esBotonDeAprender("cq_guardar_3"));
  assert.ok(horaDeAprender(20 * 60) && !horaDeAprender(19 * 60 + 59) && !horaDeAprender(22 * 60));
  console.log("aprender por WhatsApp: OK");
}
main();
