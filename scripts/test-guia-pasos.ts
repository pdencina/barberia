// npx tsx scripts/test-guia-pasos.ts
import assert from "node:assert/strict";
import { faltan, guiaAbono, guiaTerminal, guiasDePantalla } from "../src/lib/guia-pasos";

const conToken = guiaTerminal({ tokenGuardado: true, proveedor: "mercadopago", maquinas: 0, cobros: 0 })!;
assert.equal(faltan(conToken)[0].id, "maquina");
const conSn = guiaTerminal({ tokenGuardado: true, proveedor: "mercadopago", maquinas: 1, cobros: 0 })!;
assert.deepEqual(faltan(conSn).map((p) => p.id), ["pdv", "probar"]); // apenas pone el SN, sigue lo que falta
assert.equal(faltan(guiaTerminal({ tokenGuardado: true, proveedor: "mercadopago", maquinas: 1, cobros: 3 })!).length, 0);
assert.equal(faltan(guiaTerminal({ tokenGuardado: true, proveedor: "mercadopago", maquinas: 1, cobros: 0, pdv: true })!)[0].id, "probar");
assert.equal(guiaTerminal({ tokenGuardado: false, proveedor: "tuu", maquinas: 0, cobros: 0 }), null);

const nada = guiaTerminal({ tokenGuardado: false, proveedor: "mercadopago", maquinas: 0, cobros: 0 })!;
assert.equal(guiasDePantalla("/dashboard", [nada]).length, 0); // a quien no usa máquina no se le insiste en el Inicio
assert.equal(guiasDePantalla("/dashboard/terminal-pos", [nada]).length, 1);
assert.equal(guiasDePantalla("/dashboard", [conSn]).length, 1);
assert.equal(guiasDePantalla("/dashboard/configuracion", [guiaAbono({ activado: false, conectado: false })]).length, 0);
assert.equal(guiasDePantalla("/dashboard/configuracion", [guiaAbono({ activado: true, conectado: false })]).length, 1);
const negocio = { id: "negocio" as const, titulo: "n", pasos: [{ id: "datos", titulo: "d", como: "", hecho: false }] };
assert.equal(guiasDePantalla("/dashboard/servicios", [negocio]).length, 1);
assert.equal(guiasDePantalla("/dashboard", [negocio]).length, 0);
assert.equal(guiasDePantalla("/dashboard/configuracion/facturacion", [negocio]).length, 0);
console.log("OK guía de pasos");
