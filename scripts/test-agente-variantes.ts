// Formas reales en que escriben los clientes (chats de diciembre 2026). Ejecutar: npx tsx scripts/test-agente-variantes.ts
import assert from "node:assert/strict";
import { tipoDeAviso, estaAfuera } from "../src/lib/agente/aviso-cliente";
import { respuestaDeAtraso } from "../src/lib/agente/atraso";
import { esAutorespuestaAjena } from "../src/lib/agente/menu";
for (const t of ["estoy afuera!", "estoy afuerita", "estoy afuerieta", "hola buen dia llegamos", "llegamos", "ya estoy aca", "estoy en la puerta", "hola, ya llegamos al lugar"]) assert.ok(estaAfuera(t), t);
for (const t of ["voy de camino", "hola estoy llegando", "voy en camino", "llego en 8 minutos"]) { assert.equal(tipoDeAviso(t), "camino", t); assert.equal(estaAfuera(t), false, t); }
for (const t of ["no alcanzamos a llegar", "no alcanzo a llegar", "no voy a poder ir"]) assert.equal(tipoDeAviso(t), "noasisto", t);
const d: any = { personalizadas: [{ claves: ["atrasado"], respuesta: "Te esperamos máximo 10 minutos." }] };
for (const t of ["voy ultra atrasado", "voy un poco atrasado", "hola , disculpa cuánto es lo más tarde que puedo llegar ?"]) assert.ok(respuestaDeAtraso(t, d), t);
assert.ok(esAutorespuestaAjena("Gracias por comunicarte con Tortas La Fer. ¿Cómo podemos ayudarte?"));
for (const t of ["gracias por todo", "gracias, voy en camino"]) assert.equal(esAutorespuestaAjena(t), false, t);
console.log("variantes: OK");
