// Casos reales del 24-25 dic. Ejecutar: npx tsx scripts/test-agente-avisos-simples.ts
import assert from "node:assert/strict";
import { pideAgregarCejas, agregarCejas, type CitaConServicio } from "../src/lib/agente/agregar-servicio";
import { respuestaDeAtraso } from "../src/lib/agente/atraso";
import { tipoDeAviso } from "../src/lib/agente/aviso-cliente";
import { avisoDeConsulta, botonesDeConsulta } from "../src/lib/agente/consultas";

async function main() {
  assert.ok(pideAgregarCejas("pero quería cambiar el corte para incluir también el perfilado de cejas en el pago"));
  assert.ok(pideAgregarCejas("me puedes agregar las cejas?"));
  for (const t of ["cuánto sale agregar cejas?", "hacen perfilado de cejas?", "no quiero agregar cejas", "quiero agendar corte y cejas"]) assert.equal(pideAgregarCejas(t), false, t);
  const hechos: string[] = [];
  const ops = (c: CitaConServicio[], min = 45) => ({ citas: async () => c, catalogo: async () => [{ id: "s2", nombre: "Corte + Cejas", precio: 18000, duracion: min }], cambiar: async (_: string, s: { id: string }) => { hechos.push(s.id); return true; } });
  const cita: CitaConServicio = { id: "a", servicios: ["Corte de cabello"], minutos: 45, conAbono: false };
  assert.match((await agregarCejas(ops([cita])))!.texto, /Corte \+ Cejas\* por \$18\.000/); assert.deepEqual(hechos, ["s2"]);
  assert.ok((await agregarCejas(ops([cita], 60)))!.avisar);
  assert.ok((await agregarCejas(ops([{ ...cita, conAbono: true }])))!.avisar);
  assert.ok((await agregarCejas(ops([cita, cita])))!.avisar);
  assert.equal(await agregarCejas(ops([])), null);
  assert.equal(hechos.length, 1);
  const datos: any = { personalizadas: [{ claves: ["atraso"], respuesta: "Podemos esperarte máximo 10 minutos." }] };
  assert.match(respuestaDeAtraso("Hola , disculpa cuánto es lo más tarde que puedo llegar ? Tengo hora a las 3:45", datos)!, /10 minutos[\s\S]*bloqueada/);
  assert.equal(tipoDeAviso("No quiero cancelar"), "mantengo");
  const a = avisoDeConsulta({ numero: 79, pregunta: "🚨 URGENTE, está afuera y no le abren: no sale nadie" });
  assert.match(a, /^🚨 \*Consulta #79\* · URGENTE\nEstá afuera y no le abren\n\n«no sale nadie»/);
  assert.equal(botonesDeConsulta(a)?.length, 2);
  console.log("avisos simples: OK");
}
main();
