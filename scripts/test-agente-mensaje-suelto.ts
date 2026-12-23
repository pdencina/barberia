// npx tsx scripts/test-agente-mensaje-suelto.ts
import assert from "node:assert/strict";
import { esPalabraSuelta, nombreTrasSuHora } from "../src/lib/agente/mensaje-suelto";

const pros = [{ nombre: "Enzo Perez" }, { nombre: "Dylan Perez" }];
const plantilla = "Hola Alan! Tu hora en Estudio Levels quedó agendada: Corte con Enzo Perez hoy a las 16:00.";
assert.match(nombreTrasSuHora("Enzo", plantilla, pros)!, /Enzo Perez/);
assert.equal(nombreTrasSuHora("Dylan", plantilla, pros), null);
assert.equal(nombreTrasSuHora("Enzo", "¿Con quién quieres agendar?", pros), null);
assert.equal(nombreTrasSuHora("quiero con Enzo mañana", plantilla, pros), null);
assert.ok(esPalabraSuelta("Dice"));
assert.ok(!esPalabraSuelta("cuanto vale") && !esPalabraSuelta("👍"));
console.log("mensaje suelto: OK");
