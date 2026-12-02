import assert from "node:assert/strict";
import { resumenDeTraspaso, resumenTraspasoActivo } from "../src/lib/agente/traspaso-resumen";
import { avisoDeConsulta, botonesDeConsulta } from "../src/lib/agente/consultas";

assert.equal(resumenDeTraspaso("quiero cambiar mi hora para el viernes a las 16:30"), "Cliente quiere cambiar su hora · ya dijo: viernes 16:30 · falta pedirle: nombre, profesional");
assert.equal(resumenDeTraspaso("necesito cancelar"), "Cliente quiere cancelar su hora · falta pedirle: día, hora, nombre, profesional");
assert.equal(resumenDeTraspaso("si se desocupa algo avísenme"), "Cliente quiere que le avisen si se libera una hora · falta pedirle: día, hora, nombre, profesional");
assert.equal(resumenDeTraspaso("hacen descuento a estudiantes?"), null);
assert.equal(resumenDeTraspaso(""), null); assert.equal(resumenDeTraspaso(undefined), null);
// El aviso conserva el encabezado que usan los botones, con o sin resumen.
const sin = avisoDeConsulta({ numero: 3, pregunta: "¿Hay cuotas?" }), con = avisoDeConsulta({ numero: 3, pregunta: "necesito cancelar", resumen: resumenDeTraspaso("necesito cancelar") });
assert.ok(con.includes("📋 Cliente quiere cancelar")); assert.ok(!sin.includes("📋"));
assert.deepEqual(botonesDeConsulta(con)?.map((b: any) => b.id), botonesDeConsulta(sin)?.map((b: any) => b.id));
assert.equal(resumenTraspasoActivo({}), false); assert.equal(resumenTraspasoActivo({ AGENTE_RESUMEN_TRASPASO: "1" }), true);
console.log("ok traspaso-resumen");
