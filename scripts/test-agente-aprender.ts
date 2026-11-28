// Analizar y aprender de las conversaciones. Sin red, base ni llaves. Ejecutar: npx tsx scripts/test-agente-aprender.ts
import assert from "node:assert/strict";
import { armarTranscripcion, leerAnalisis, leerPreguntas, clavesValidas } from "../src/lib/agente/aprender";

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
console.log("analizar y aprender: OK");
