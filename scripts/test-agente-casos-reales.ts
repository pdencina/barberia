import assert from "node:assert/strict";
import { anonimizar, claves, construirCaso, correrCasos } from "../src/lib/agente/casos-reales";

(async () => {
  assert.equal(anonimizar("escríbeme a juan@mail.com o al +56 9 7949 9035"), "escríbeme a [correo] o al [número]");
  assert.deepEqual(claves("El curso vale $390.000 y parte 04:00. Info https://x.cl/a."), ["$390.000", "04:00", "https://x.cl/a"]);
  const c = construirCaso({ pregunta: "cuánto vale el curso?", respuestaCorrecta: "Vale $390.000.", origen: "aprender" });
  assert.deepEqual(c, { pregunta: "cuánto vale el curso?", debeContener: ["$390.000"], origen: "aprender" });
  assert.equal(construirCaso({ pregunta: "mi correo es a@b.cl cuánto vale", respuestaCorrecta: "$1.000", origen: "derivada" }), null, "con datos personales no se guarda");
  assert.equal(construirCaso({ pregunta: "hola buenas tardes", respuestaCorrecta: "sin cifras", origen: "manual" }), null);
  assert.equal(construirCaso({ pregunta: 1, respuestaCorrecta: "x", origen: "manual" }), null);
  const r = await correrCasos([c!, { pregunta: "cuándo parte", debeContener: ["04:00"], origen: "manual" }], async (p) => (p.includes("vale") ? "Vale $390.000" : null));
  assert.equal(r.total, 2); assert.deepEqual(r.fallas, [{ pregunta: "cuándo parte", faltan: ["04:00"] }]);
  console.log("ok casos-reales");
})();
