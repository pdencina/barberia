// Caché de prompt y medición de uso: lógica pura, sin red.
import assert from "node:assert/strict";
import { armarSistema, cacheActivo, leerUso, aciertoCache, lineaUso, lineaError } from "../src/lib/agente/ia-cache";
import { responderConIA, REGLA_HISTORIAL } from "../src/lib/agente/ia-respuesta";

(async () => {
  // Apagado: texto único, igual que antes.
  assert.equal(armarSistema("BASE", "EXTRA", false), "BASEEXTRA");
  // Encendido: base cacheable, extra aparte y sin caché.
  const b = armarSistema("BASE", "EXTRA", true) as any[];
  assert.equal(b.length, 2); assert.deepEqual(b[0].cache_control, { type: "ephemeral" }); assert.equal(b[1].cache_control, undefined);
  assert.equal((armarSistema("BASE", "", true) as any[]).length, 1);
  assert.equal(cacheActivo({}), false); assert.equal(cacheActivo({ AGENTE_IA_CACHE: "1" }), true); assert.equal(cacheActivo({ AGENTE_IA_CACHE: "0" }), false);
  // Uso
  assert.equal(leerUso(null), null); assert.equal(leerUso({}), null);
  const u = leerUso({ usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 900, cache_creation_input_tokens: 0 } })!;
  assert.deepEqual(u, { entrada: 100, salida: 20, lecturaCache: 900, escrituraCache: 0 });
  assert.equal(aciertoCache(u), 90);
  assert.equal(leerUso({ usage: { input_tokens: "x", output_tokens: -3 } })!.entrada, 0);
  assert.ok(lineaUso("guiada", u).startsWith("[agente-ia-uso] "));
  // La base debe ser idéntica entre mensajes distintos (si no, el caché nunca acierta): lo que cambia va en `extra`.
  const ctx = "P: ¿Cuánto cuesta el curso?\nR: El curso cuesta $390.000.\n\nP: ¿Qué días son?\nR: Martes y miércoles.\n\nP: ¿Dónde es?\nR: En Estudio Levels.";
  const vistos: { sistema: string; sistemaBase?: string; sistemaExtra?: string }[] = [];
  const llamar = async (a: any) => { vistos.push(a); return "No sé"; };
  await responderConIA("hola cuanto cuesta", { contexto: ctx, nombreNegocio: "X", guiada: true, redactar: true }, { llamar });
  await responderConIA("y el sábado?", { contexto: ctx, nombreNegocio: "X", guiada: true, redactar: true, historial: [{ rol: "cliente", texto: "hola" }], tema: [1] }, { llamar });
  assert.equal(vistos.length, 2);
  assert.equal(vistos[0].sistemaBase, vistos[1].sistemaBase, "la base no cambia entre mensajes");
  assert.equal(vistos[0].sistemaExtra, ""); assert.equal(vistos[1].sistemaExtra, REGLA_HISTORIAL);
  for (const v of vistos) assert.equal(v.sistema, (v.sistemaBase ?? "") + (v.sistemaExtra ?? ""));
  assert.equal(lineaError("guiada", 400, JSON.stringify({ error: { type: "invalid_request_error", message: "cache_control no permitido" } })), '[agente-ia-error] {"etapa":"guiada","estado":400,"error":"invalid_request_error: cache_control no permitido"}');
  assert.ok(lineaError("x", 500, "no es json").includes('"error":"no es json"'));
  console.log("ok ia-cache");
})();
