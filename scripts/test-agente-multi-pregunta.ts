import assert from "node:assert/strict";
import { partirPreguntas, responderPartes, multiPreguntaActivo, MAX_PARTES } from "../src/lib/agente/multi-pregunta";

(async () => {
  assert.deepEqual(partirPreguntas("cuánto vale el curso y cuándo empieza?"), ["cuánto vale el curso", "cuándo empieza"]);
  assert.deepEqual(partirPreguntas("¿Dónde están? ¿Hasta qué hora abren?"), ["Dónde están", "Hasta qué hora abren"]);
  assert.deepEqual(partirPreguntas("tienen hora hoy?\ncuánto cuesta la barba?"), ["tienen hora hoy", "cuánto cuesta la barba"]);
  assert.deepEqual(partirPreguntas("cuánto cuesta y también qué días son"), ["cuánto cuesta", "qué días son"]);
  // Una sola pregunta o una "y" que no separa preguntas: no se parte.
  assert.equal(partirPreguntas("quiero corte y barba"), null);
  assert.equal(partirPreguntas("cuánto cuesta el corte y la barba?"), null);
  assert.equal(partirPreguntas("hola?"), null);
  assert.equal(partirPreguntas(undefined), null);
  assert.equal(partirPreguntas("a?"), null);
  // Más de MAX_PARTES: se deja el flujo de antes (derivar).
  assert.equal(MAX_PARTES, 3);
  assert.equal(partirPreguntas("dónde están? cuánto cuesta? qué horario tienen? aceptan tarjeta?"), null);
  // Responder: todas con respuesta → se unen; una sin respuesta → null (nada parcial); error → null.
  const base: Record<string, string | null> = { "cuánto vale el curso": "El curso vale $390.000.", "cuándo empieza": "Empieza el 4 de enero.", "dónde es": null };
  const r = async (p: string) => base[p] ?? null;
  assert.equal(await responderPartes("cuánto vale el curso y cuándo empieza?", r), "El curso vale $390.000.\n\nEmpieza el 4 de enero.");
  assert.equal(await responderPartes("cuánto vale el curso y dónde es?", r), null);
  assert.equal(await responderPartes("cuánto vale el curso y cuándo empieza?", async () => { throw new Error("x"); }), null);
  assert.equal(await responderPartes("cuánto vale el curso y cuándo empieza?", async () => "Lo mismo."), "Lo mismo.", "sin repetir respuestas iguales");
  assert.equal(multiPreguntaActivo({}), false); assert.equal(multiPreguntaActivo({ AGENTE_MULTI_PREGUNTA: "1" }), true);
  console.log("ok multi-pregunta");
})();
