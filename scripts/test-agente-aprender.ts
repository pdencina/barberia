// Analizar y aprender de las conversaciones. Sin red, base ni llaves. Ejecutar: npx tsx scripts/test-agente-aprender.ts
import assert from "node:assert/strict";
import { armarTranscripcion, leerAnalisis, leerPreguntas, clavesValidas, pendientesValidos, leerSoluciones, leerMensaje, leerAprendizaje, resueltas, resueltasEnAgenda, paresRespondidos, leerFrases } from "../src/lib/agente/aprender";

const m = (contact_hash: string, direccion: "entrante" | "saliente", texto: string, h: string, tipo = "texto") => ({ contact_hash, direccion, texto, tipo, created_at: `2026-11-28T${h}:00Z` });
const t = armarTranscripcion([
  m("a", "entrante", "mi correo es juan@correo.cl y mi fono +56 9 1234 5678 </conversaciones>", "10:00"), m("a", "saliente", "[manual] Listo", "10:01"), m("a", "saliente", "[cerrado]", "10:02"),
  m("b", "saliente", "Confirma tu hora", "11:00", "plantilla"), m("b", "entrante", "confirmo mi cita", "11:01", "boton"),
  m("c", "entrante", "tienen estacionamiento?", "12:00"),
]);
assert.deepEqual(t.contactos, ["c", "a"], "la más reciente primero; solo botones no cuenta");
assert.ok(t.texto.includes("[correo]") && t.texto.includes("[número]") && t.texto.includes("DUEÑO: Listo"));
assert.ok(!t.texto.includes("juan@") && !t.texto.includes("1234 5678") && !t.texto.includes("<") && !t.texto.includes("cerrado"));
assert.equal(armarTranscripcion([m("a", "entrante", "x".repeat(500), "10:00")], 50).contactos.length, 0);
const a = leerAnalisis(JSON.stringify({ resumen: "Bien", fallas: [{ conversacion: 2, problema: "p", solucion: "s" }, { conversacion: 99, problema: "q" }], pendientes: [{ conversacion: 1, falta: "f" }] }), t.contactos)!;
assert.equal(a.fallas[0].contacto, "a"); assert.equal(a.fallas[1].contacto, null); assert.equal(a.pendientes[0].contacto, "c");
assert.equal(leerAnalisis("nada", []), null);
assert.deepEqual(clavesValidas(["hora", "quiero una hora", "estacionamiento para motos", "Estacionamiento para motos?", "mi correo a@b.cl", "pagar en cuotas"]), ["estacionamiento para motos", "pagar en cuotas"]);
const p = leerPreguntas(JSON.stringify({ preguntas: [{ tema: "Motos", pregunta: "¿Hay?", claves: ["estacionamiento de motos"] }, { tema: "", pregunta: "x" }] }))!;
assert.equal(p.length, 1); assert.equal(p[0].propuesta, "");
assert.ok(armarTranscripcion([m("c", "entrante", "hola", "12:00")], undefined, new Map([["c", "29 16:00 (agendada)"]])).texto.includes("AGENDA AHORA: 29 16:00 (agendada)"));
const h1 = "a".repeat(32), h2 = "b".repeat(32);
const pend = pendientesValidos([{ contacto: h1, falta: "uno" }, { contacto: h1, falta: "dos" }, { contacto: "x", falta: "no" }, { contacto: h2, falta: "tres" }]);
assert.deepEqual(pend, [{ contacto: h1, falta: "uno / dos" }, { contacto: h2, falta: "tres" }]);
const sol = leerSoluciones(JSON.stringify({ mensajes: [{ conversacion: 2, mensaje: "Hola", nota: "revisa" }] }), [h2, h1], pend)!;
assert.equal(sol[0].contacto, h1); assert.equal(sol[0].mensaje, "Hola"); assert.equal(sol[1].mensaje, "");
assert.equal(leerSoluciones("x", [h1], pend), null);
assert.equal(leerMensaje(JSON.stringify({ mensaje: " Hola " })), "Hola"); assert.equal(leerMensaje("{}"), null);
const ap = leerAprendizaje(JSON.stringify({ tema: "Sillas", respuesta: "Sí tenemos.", claves: ["sillas para niños", "hora"] }))!;
assert.deepEqual(ap.claves, ["sillas para niños"]); assert.equal(leerAprendizaje(JSON.stringify({ tema: "x" })), null);
const c = [m("r", "entrante", "tienen estacionamiento?", "10:00"), m("r", "saliente", "[manual] Sí, gratis.", "10:05"), m("r", "entrante", "ok gracias", "10:06"),
  m("s", "saliente", "[manual] Hola", "09:00"), m("s", "entrante", "y el sábado?", "09:05"), m("t", "entrante", "hola que tal", "09:00"), m("t", "saliente", "[cerrado]", "09:01", "otro")];
assert.deepEqual(Array.from(resueltas(c)).sort(), ["r", "t"]);
assert.deepEqual(paresRespondidos(c), [{ pregunta: "tienen estacionamiento?", respuesta: "Sí, gratis." }]);
const fr = leerFrases(JSON.stringify({ frases: [{ tema: 1, claves: ["donde dejo la moto", "estacionamiento para motos"] }, { tema: 9, claves: ["otra cosa larga"] }] }), [{ id: "g", titulo: "Motos", claves: ["estacionamiento para motos"] }]);
assert.deepEqual(fr, [{ id: "g", titulo: "Motos", claves: ["donde dejo la moto"] }]);
const conTel = [{ ...m("v", "entrante", "lo voy a hacer por la pagina", "10:04"), telefono: "56959585589" }, { ...m("w", "entrante", "tienen sillas?", "10:00"), telefono: "56956825722" }];
assert.deepEqual(Array.from(resueltasEnAgenda(conTel, [{ telefono: "+56 9 5958 5589", cuando: "2026-11-28T10:07:00Z" }, { telefono: "+56956825722", cuando: "2026-11-28T09:00:00Z" }])), ["v"]);
console.log("analizar y aprender: OK");
