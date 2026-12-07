import assert from "node:assert";
import { esSaludo, esSoloSaludo } from "../src/lib/agente/menu";
import { correoMalEscrito, textoCorreoInvalido } from "../src/lib/agente/correo";
import { responderMiCita } from "../src/lib/agente/mi-cita";
(async () => {
  for (const t of ["Hols amigo", "Holo rey", "holaa", "Holiii", "hola crack", "wena po", "ola"]) { assert(esSaludo(t) || esSoloSaludo(t), `saludo: ${t}`); assert(esSoloSaludo(t), `solo saludo: ${t}`); }
  for (const t of ["hola quiero reservar", "hola cuanto cuesta el curso", "holograma"]) assert(!esSoloSaludo(t), `no saludo: ${t}`);
  const m = correoMalEscrito("Mariajosesilvaaguilera@gmailcom, me puedes confirmar");
  assert(m && m.sugerido === "Mariajosesilvaaguilera@gmail.com", JSON.stringify(m));
  assert(correoMalEscrito("juan@hotmail")?.escrito === "juan@hotmail");
  assert(correoMalEscrito("pedro@gmail..com")?.sugerido === "pedro@gmail.com");
  assert(correoMalEscrito("ana@correo.cl y mas") === null);
  assert(correoMalEscrito("hola @ todos") === null);
  assert(textoCorreoInvalido(m!).includes("gmail.com"));
  const r = await responderMiCita("me puedes confirmar si tengo una hora Mariajosesilvaaguilera@gmailcom", "2026-12-06", async () => { throw new Error("no debe buscar"); }, "56911111111");
  assert(r && !r.sinResultado && r.texto.includes("gmail.com"), r?.texto);
  console.log("OK saludos mal escritos y correos con error.");
})();
