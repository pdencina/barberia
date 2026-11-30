// Qué revisa la IA. Ejecutar: npx tsx scripts/test-agente-revisar-hilo.ts
import assert from "node:assert/strict";
import { hiloARevisar } from "../src/lib/agente/revisar-hilo";
const m = (direccion: string, texto: string, created_at: string) => ({ direccion, texto, created_at });
const r = hiloARevisar([m("saliente", "[cerrado]", "2026-11-30T03:00:00Z"), m("entrante", "Deseo cancelar", "2026-11-28T12:54:00Z"), m("saliente", "[manual] Revisamos", "2026-11-28T18:41:00Z"), m("entrante", "algo viejo", "2026-11-20T12:00:00Z")]);
assert.deepEqual(r.mensajes.map((x) => x.texto), ["Deseo cancelar", "[manual] Revisamos"]);
assert.equal(r.cerrado, true); assert.equal(r.ultimoCliente, "2026-11-28T12:54:00Z");
assert.equal(hiloARevisar([m("saliente", "[cerrado]", "2026-11-30T03:00:00Z")]).mensajes.length, 0);
assert.equal(hiloARevisar([m("saliente", "[cerrado]", "2026-11-28T10:00:00Z"), m("entrante", "hola", "2026-11-28T11:00:00Z")]).cerrado, false);
console.log("revisar hilo: OK");
