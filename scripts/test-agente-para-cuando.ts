// Issue #672: "¿Para cuándo tiene hora Nicolás?" con el profesional cargado como "Nico Pérez".
// Antes "Nicolás" no calzaba con "Nico", la consulta perdía a la persona y la IA respondía solo con el enlace de su agenda.
// Datos simulados: reloj fijo y agenda en memoria; sin red, sin base, sin llaves.
// Ejecutar: npx tsx scripts/test-agente-para-cuando.ts
import assert from "node:assert/strict";
import { responderDisponibilidad, textoSinAgenda, type HorasLibres } from "../src/lib/agente/disponibilidad";
import { palabraCalza } from "../src/lib/agente/nombres";
import type { DatosFaq } from "../src/lib/agente/faq-fija";

let casos = 0;
const caso = async (nombre: string, fn: () => Promise<void> | void) => { casos++; try { await fn(); } catch (e) { throw new Error(`${nombre}: ${e instanceof Error ? e.message : "fallo"}`); } };
// Martes 3-nov-2026, 12:00 en Chile.
const AHORA = Date.UTC(2026, 10, 3, 15, 0);
const GENERAL = "https://sintetico.invalid/b/negocio", NICO = "https://sintetico.invalid/negocio/nico-perez";
const datos: DatosFaq = {
  negocio: { nombre: "N", direccion: "D", telefono: "T", linkReserva: GENERAL }, horario: [], servicios: [],
  profesionales: [
    { id: "n", nombre: "Nico Pérez", link: NICO },
    { id: "d", nombre: "Dylan Pérez", link: "https://sintetico.invalid/negocio/dylan-perez" },
    { id: "m", nombre: "Matías Soto", link: "https://sintetico.invalid/negocio/matias-soto" },
  ],
};
const agenda = (a: Record<string, string[]>) => ({
  ahora: () => AHORA,
  horasLibres: async (id: string, fecha: string): Promise<HorasLibres> => ({ slots: (a[`${id}|${fecha}`] ?? []).map((h) => `${fecha}T${h}:00`), cerrado: false, fueraDeVentana: false }),
});

(async () => {
  await caso("nombres: el nombre completo calza con el apodo cargado (y no al revés con cualquier cosa)", () => {
    assert.ok(palabraCalza("nicolas", "nico"));
    assert.ok(palabraCalza("nico", "nicolas"));
    assert.ok(palabraCalza("matias", "mati"));
    assert.ok(!palabraCalza("nicolasito", "nic"), "apodos de menos de 4 letras no cuentan");
    assert.ok(!palabraCalza("tiene", "dylan"));
  });
  await caso("¿Para cuándo tiene hora Nicolás? → horas reales de Nico Pérez (no el enlace general ni la lista de todos)", async () => {
    const r = await responderDisponibilidad("¿Para cuándo tiene hora Nicolás?", datos, agenda({ "n|2026-11-05": ["10:00", "11:00"], "d|2026-11-03": ["16:00"] }));
    assert.equal(r.tipo, "respuesta");
    if (r.tipo !== "respuesta") return;
    assert.ok(r.texto.startsWith("*Nico Pérez* no tiene horas disponibles hoy."), r.texto);
    assert.ok(r.texto.includes("Su próxima disponibilidad es el jueves 5 de noviembre:\n10:00 · 11:00"), r.texto);
    assert.ok(r.texto.includes(NICO));
    assert.equal(r.oferta?.opciones[0].id, "n");
  });
  await caso("Nicolás con horas hoy: las lista y guarda la oferta para seguir la conversación", async () => {
    const r = await responderDisponibilidad("cuando tiene hora nicolas?", datos, agenda({ "n|2026-11-03": ["15:00", "16:00"] }));
    assert.equal(r.tipo, "respuesta");
    if (r.tipo !== "respuesta") return;
    assert.ok(r.texto.startsWith("*Nico Pérez* tiene disponible hoy:\n15:00 · 16:00"), r.texto);
    assert.deepEqual(r.oferta?.opciones.map((o) => o.id), ["n"]);
  });
  await caso("Dylan Pérez sigue siendo Dylan (el apellido compartido no confunde)", async () => {
    const r = await responderDisponibilidad("dylan perez tiene hora hoy?", datos, agenda({ "d|2026-11-03": ["16:00"] }));
    assert.ok(r.tipo === "respuesta" && r.texto.startsWith("*Dylan Pérez* tiene disponible hoy"));
  });
  await caso("agenda caída: aviso honesto con el enlace de Nico y derivación; nada para mensajes que no son de horas", () => {
    const t = textoSinAgenda("¿Para cuándo tiene hora Nicolás?", datos);
    assert.equal(t, `En este momento no pude revisar la agenda de *Nico Pérez* para confirmarte las horas libres.\n\nPuedes verlas aquí:\n${NICO}\n\nLe aviso al equipo para que te confirme la disponibilidad por aquí.`);
    assert.ok(textoSinAgenda("tienen hora hoy?", datos)?.includes(GENERAL));
    assert.equal(textoSinAgenda("hacen degrade?", datos), null);
    assert.equal(textoSinAgenda("cuanto cuesta el corte", datos), null);
    assert.equal(textoSinAgenda("¿Para cuándo tiene hora Nicolás?", null), null);
  });
  console.log(`test-agente-para-cuando: ${casos} casos OK`);
})().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
