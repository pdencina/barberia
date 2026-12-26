// Casos reales del 26 dic. Ejecutar: npx tsx scripts/test-agente-instagram-directas.ts
import assert from "node:assert/strict";
import { responderFaq } from "../src/lib/agente/faq-fija";
import { preguntaDeCurso } from "../src/lib/agente/instagram";
const d: any = { negocio: { nombre: "X", direccion: "Calle 1, Santiago", linkReserva: "https://a.cl" }, servicios: [], horarios: [], profesionales: [] };
const r = responderFaq("¿Donde están ubicados?📍", d);
assert.equal(r.tipo, "respuesta");
assert.ok(preguntaDeCurso("hola, quedan cupos para el curso de barbería?"));
assert.equal(preguntaDeCurso("¿Donde están ubicados?📍"), false);
console.log("instagram directas: OK");
