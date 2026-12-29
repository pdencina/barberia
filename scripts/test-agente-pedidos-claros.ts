import assert from "node:assert/strict";
import { diceConfirmarHora, respuestaConfirmaHora, pideCotizacionSinDetalle, preguntaDatoDelCurso } from "../src/lib/agente/pedidos-claros";
import { esPedidoGeneral } from "../src/lib/agente/pedir-hora";
import { pideCancelar, cancelarPorChat } from "../src/lib/agente/cancelar-chat";

(async () => {
  const hoy = "2026-12-28";
  const citas = { nombre: "P", codigo: "AAAAA", citas: [{ profesional: "Nico", fecha: "2026-12-29", hora: "08:00", servicio: "Corte" }] };
  const c = diceConfirmarHora("Confirmo la de mañana a las 8")!;
  assert.match(respuestaConfirmaHora(c, citas, hoy)!, /Nico/);
  assert.equal(respuestaConfirmaHora(diceConfirmarHora("confirmo la de mañana a las 9")!, citas, hoy), null);
  for (const t of ["no confirmo", "confirmo pero quiero cambiar la hora", "¿confirmado a las 8?", "confirmo"]) assert.equal(diceConfirmarHora(t), null, t);
  assert.ok(pideCotizacionSinDetalle("Me gustaria hacer una cotización"));
  assert.equal(pideCotizacionSinDetalle("cotización de rizos"), false);
  for (const t of ["cuánto cuesta el curso de barbería y cómo reservo mi cupo", "cuándo comienza el curso de barbería y en qué horario son las clases"]) assert.ok(preguntaDatoDelCurso(t), t);
  assert.equal(preguntaDatoDelCurso("quiero inscribirme, cuánto es"), false);
  for (const t of ["Quiero cortarme el pelo", "hola, me quiero cortar el pelo", "necesito un corte de pelo"]) assert.ok(esPedidoGeneral(t), t);
  assert.equal(esPedidoGeneral("cuanto cuesta un corte"), false);
  const p = pideCancelar("Hola, quiero q me canceles la cita del día jueves que había agendado")!;
  assert.equal(p.dia, "jueves");
  assert.equal(pideCancelar("no quiero que me canceles la cita"), null);
  let canceladas = 0;
  const ops = (inicio: string) => ({ citas: async () => [{ id: "1", inicio, nombre: "A", profesional: "Nico", conAbono: false }], cancelar: async () => { canceladas++; return true; } });
  await cancelarPorChat(null, "2026-12-28T14:00", ops("2026-12-29T10:00"), "jueves");
  assert.equal(canceladas, 0, "otro día: no se cancela");
  await cancelarPorChat(null, "2026-12-28T14:00", ops("2026-12-31T06:30"), "jueves");
  assert.equal(canceladas, 1);
  console.log("OK pedidos claros");
})();

// Al confirmar o cancelar se sabe qué hora fue.
import { cancelarCitaPropia } from "../src/lib/agente/acciones-cita";
(async () => {
  const cita = { id: "1", tenant_id: "t", client_id: "c", status: "scheduled", date: "2026-12-29", start_time: "2026-12-29T09:30:00+00:00", barber_id: null };
  const r = await cancelarCitaPropia({ tenantId: "t", clienteId: "c", referenciaRecordatorio: "r" }, { repo: { desdeRecordatorio: async () => cita, transicionar: async () => true }, ahora: () => Date.parse("2026-12-29T00:00:00Z"), notificar: async () => null });
  assert.deepEqual(r.cuando, { fecha: "2026-12-29", hora: "09:30" });
  console.log("OK hora de la acción");
})();
