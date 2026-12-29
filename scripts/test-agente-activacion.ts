// Activación guiada y ensayo sin enviar nada. npx tsx scripts/test-agente-activacion.ts
import assert from "node:assert/strict";
import { BOTONES_SUGERIDOS, faltanNecesarios, pasosDeActivacion, rubroDe, sugeridasDeRubro, type Rubro } from "../src/lib/agente/activacion";
import { ensayar, leerMemoria, MEMORIA_VACIA } from "../src/lib/agente/ensayo";

assert.equal(rubroDe("kinesiologia", []), "salud"); assert.equal(rubroDe("clinica", []), "salud"); assert.equal(rubroDe("manicure", []), "manicure"); assert.equal(rubroDe("peluqueria", []), "barberia"); assert.equal(rubroDe("otro", [{ nombre: "Esmaltado permanente" }, { nombre: "Uñas acrílicas" }, { nombre: "Corte" }]), "manicure"); assert.equal(rubroDe(null, [{ nombre: "Tarot" }]), "general");
for (const r of ["barberia", "manicure", "salud", "general"] as Rubro[]) {
  for (const s of sugeridasDeRubro(r)) assert.match(s.respuesta, /\[[^\]]+\]/, `${s.titulo}: nunca trae una respuesta inventada`);
  assert.ok(BOTONES_SUGERIDOS[r].length <= 3 && BOTONES_SUGERIDOS[r].every((b) => b.length <= 24)); assert.ok(!/curso|levels|looky/i.test(JSON.stringify([sugeridasDeRubro(r), BOTONES_SUGERIDOS[r]])), r);
}
const kine: any = { negocio: { nombre: "Kine Demo", direccion: "Av. Salud 200", telefono: null, linkReserva: "https://www.re-booking.cl/kine" }, sucursales: [], horario: [1, 2, 3, 4, 5].map((dia) => ({ dia, cerrado: false, abre: "09:00", cierra: "18:00" })), servicios: [{ id: "s", nombre: "Sesión", precio: 20000, duracionMin: 45 }, { id: "t", nombre: "Taping", precio: null, duracionMin: 20 }], profesionales: [{ id: "p1", nombre: "Tomás Rey", duracionMin: 45, link: "https://x.cl" }], personalizadas: [], botones: null };
const nada = { conectado: false, encendido: false, preguntas: 0, pendientes: 0, contexto: 0, ia: false };
assert.deepEqual(faltanNecesarios(pasosDeActivacion(null, nada)).map((p) => p.clave), ["servicios", "horario", "profesionales", "conectado"]);
assert.deepEqual(faltanNecesarios(pasosDeActivacion(kine, nada)).map((p) => p.clave), ["conectado"]); assert.deepEqual(faltanNecesarios(pasosDeActivacion(kine, { ...nada, conectado: true })), []);
assert.match(pasosDeActivacion(kine, nada)[0].detalle, /A 1 le falta/); assert.match(pasosDeActivacion(kine, nada)[1].detalle, /5 días/);
const porSucursal = { ...kine, horario: [], negocio: { ...kine.negocio, direccion: null }, sucursales: [{ id: "b", nombre: "Centro", direccion: "Calle 9", horario: kine.horario }] }; assert.deepEqual(faltanNecesarios(pasosDeActivacion(porSucursal, { ...nada, conectado: true })), [], "con sucursales, el horario y la dirección están en ellas");

async function main() {
  let red = 0; (globalThis as any).fetch = async () => { red++; throw new Error("no debe salir a la red"); };
  const a = { datos: kine, ahora: () => Date.UTC(2026, 11, 29, 15), horasLibres: async (_id: string, f: string) => ({ slots: [`${f}T15:00:00`, `${f}T16:00:00`], cerrado: false, fueraDeVentana: false }) };
  let r = await ensayar({ texto: "Hola" }, MEMORIA_VACIA, a); assert.match(r.mensajes[0].texto, /Kine Demo/); assert.deepEqual(r.mensajes[0].opciones.map((o) => o.titulo), ["Reservar hora", "Precios y horarios", "Otras preguntas"]);
  r = await ensayar({ boton: "p2" }, r.memoria, a); assert.match(r.mensajes[0].texto, /20\.000[\s\S]*Av\. Salud 200/);
  r = await ensayar({ boton: "p1" }, r.memoria, a); assert.ok(r.mensajes[0].opciones.some((o) => /15:00/.test(o.titulo)));
  r = await ensayar({ boton: "r1" }, JSON.parse(JSON.stringify(r.memoria)), a); assert.match(r.mensajes[0].texto, /nombre completo/); r = await ensayar({ texto: "Ana Soto ana@correo.cl" }, r.memoria, a);
  if (!r.reservo) r = await ensayar({ boton: "r1" }, r.memoria, a); assert.equal(r.reservo, true, "llega hasta el final de la reserva"); assert.match(r.mensajes[0].texto, /¡Listo, Ana!/);
  r = await ensayar({ texto: "tienen estacionamiento?" }, MEMORIA_VACIA, a); assert.equal(r.avisaEquipo, true); assert.equal(MEMORIA_VACIA.historia.length, 0, "cada ensayo parte limpio");
  for (const mala of [null, 5, { estado: { etapa: "x" } }, { estado: { etapa: "oferta", datos: {} }, historia: [1, "a".repeat(999)], ultimo: 3 }]) { const m = leerMemoria(mala); assert.ok(m.historia.every((x) => x.length <= 300)); await ensayar({ texto: "hola" }, m, a); }
  assert.equal(red, 0); console.log("OK activación y ensayo");
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
