import assert from "node:assert/strict";
import { esCierreConversacion } from "../src/lib/agente/menu";

for (const t of ["Bien gracias", "bien, gracias!", "Muy bien gracias", "Todo bien gracias 🙌", "Está bien, muchas gracias"]) assert.equal(esCierreConversacion(t), true, t);
for (const t of ["bien y el precio?", "quiero cambiar la hora", "bien a las 5", "no me fue bien"]) assert.equal(esCierreConversacion(t), false, t);
console.log("OK bien gracias");
