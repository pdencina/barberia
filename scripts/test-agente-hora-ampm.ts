// Toda hora que lee el cliente dice AM o PM. Ejecutar: npx tsx scripts/test-agente-hora-ampm.ts
import assert from "node:assert/strict";
import { conAmPm } from "../src/lib/hora-ampm";
import { botonesDeLista, listaDeHoras } from "../src/lib/agente/reserva-chat";

for (const [a, b] of [
  ["1. *06:00* con Nico\n2. *19:00* con Javier", "1. *06:00 AM* con Nico\n2. *19:00 PM* con Javier"],
  ["Tengo: 11:45 · 12:00 · 20:15.", "Tengo: 11:45 AM · 12:00 PM · 20:15 PM."],
  ["Lunes a viernes 09:00-21:00", "Lunes a viernes 09:00 AM a 21:00 PM"], ["de 19:00 a 22:30 hrs.", "de 19:00 PM a 22:30 PM"],
  ["«la de las 15:15»", "«la de las 15:15 PM»"],
  ["a las *19:00 (PM)*", "a las *19:00 PM*"],
  // Lo que ya lo dice, o no es una hora, queda igual.
  ...["a las 19:00 PM", "a las *07:00* am", "a las 07:30 p. m.", "a las 11:00 de la noche", "https://x.cl/a?h=19:00", "2026-12-30T19:00:00", "$390.000", "N.º de cuenta: 1012873053"].map((x) => [x, x]),
]) { assert.equal(conAmPm(a), b); assert.equal(conAmPm(conAmPm(a)), b, "aplicarlo dos veces no lo repite"); }

const of = (...x: [string, string][]) => ({ horaExacta: null, opciones: [], sugeridas: x.map(([hora, nombre], i) => ({ id: String(i), nombre, duracionMin: 45, fecha: "2026-12-30", hora })) }) as any;
const l = listaDeHoras(of(["06:00", "Nico Levels"], ["19:00", "Javier Demo"], ["20:15", "Maximiliano Demo"]), "2026-12-29")!;
assert.deepEqual(l.filas.map((f) => f.title), ["06:00 AM · Nico", "19:00 PM · Javier", "Otro día u hora"]);
const largo = listaDeHoras(of(["20:15", "Maximiliano Demo"]), "2026-12-29")!; assert.match(largo.filas[0].title, /^20:15 PM · Maximi/); assert.equal(botonesDeLista(largo)?.length, 2); assert.equal(botonesDeLista(l)?.length, 3, "siguen siendo botones aunque el nombre sea largo");
console.log("hora AM/PM: OK");
