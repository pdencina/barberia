// Respuestas coherentes con el hilo (conversación real del 28-11). Ejecutar: npx tsx scripts/test-agente-coherencia.ts
import assert from "node:assert/strict";
import { preguntaPorSuCita } from "../src/lib/agente/mi-cita";
import { dudaDeHorario, confirmarHorario } from "../src/lib/agente/horario-profesional";
import { responderDisponibilidad } from "../src/lib/agente/disponibilidad";

async function main() {
  for (const t of ["quiero saber si nicolas tiene hora", "quiero saber si tienen hora mañana", "saber a que hora tiene disponible nicolas"]) assert.equal(preguntaPorSuCita(t), false, t);
  for (const t of ["quiero saber a que hora tengo cita", "quiero saber si se agendo mi hora", "ya agende", "A qué hora tengo hoy?", "a que hora me toca mañana"]) assert.equal(preguntaPorSuCita(t), true, t);
  for (const t of ["de la mañana?", "no está mal el horario? creo que es muy temprano", "es correcto ese horario?"]) assert.ok(dudaDeHorario(t), t);
  for (const t of ["tienen hora de la mañana el lunes", "quiero a las 6", "hola"]) assert.ok(!dudaDeHorario(t), t);
  const datos: any = { negocio: { nombre: "X", linkReserva: "https://x.cl/r" }, profesionales: [{ id: "n", nombre: "Nicolás Levels", link: "https://x.cl/n", duracionMin: 30 }] };
  const hor = { semana: { n: [1, 2, 3, 4, 5].map((dia) => ({ dia, trabaja: true, desde: "06:00:00", hasta: "10:00:00" })) }, vacaciones: {} };
  const c = confirmarHorario("El horario de *Nicolás Levels*:", datos, hor)!;
  assert.match(c, /06:00 \(AM\) a 10:00 \(AM\)/); assert.match(c, /Solo atiende en la mañana/);
  assert.equal(confirmarHorario("Atendemos de 10 a 19", datos, hor), null);
  const horas = ["10:00", "10:45", "11:30", "12:15", "13:00", "13:45", "14:30", "15:15"];
  const r: any = await responderDisponibilidad("que hora mas tiene?", datos, { ahora: () => Date.parse("2026-11-28T19:43:00Z"), fechaPorDefecto: "2026-11-29", profesionalPorDefecto: "n", horasOfrecidas: ["10:00"], horasLibres: async (_p: string, f: string) => ({ slots: horas.map((h) => `${f}T${h}`), cerrado: false, fueraDeVentana: false }) } as any);
  assert.equal(r.tipo, "respuesta", JSON.stringify(r)); assert.ok(r.texto.includes("15:15"), r.texto);
  console.log("coherencia: OK");
}
main();
