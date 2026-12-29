// Medición de anuncios y recordatorio de reserva. Puro. Ejecutar: npx tsx scripts/test-agente-embudo.ts
import assert from "node:assert/strict";
import { anunciosDelAviso, resumirEmbudo, type EntradaFila } from "../src/lib/agente/embudo-anuncios";
import { correspondeSeguimiento, horaDeSeguimiento } from "../src/lib/agente/seguimiento-reserva";

const aviso = { entry: [{ changes: [{ value: { messages: [{ id: "w1", referral: { source_type: "ad", source_id: "120210", headline: "Corte en  Levels", ctwa_clid: "SECRETO" } }, { id: "w2" }] } }] }] };
const m = anunciosDelAviso(aviso);
assert.deepEqual(m.get("w1"), { anuncioId: "120210", tipo: "ad", titular: "Corte en Levels" }); assert.equal(m.size, 1); assert.ok(!JSON.stringify(Array.from(m)).includes("SECRETO"));

const e = (telefono: string, anuncio_id: string, llegada: string, x: Partial<EntradaFila> = {}): EntradaFila => ({ telefono, anuncio_id, titular: `Anuncio ${anuncio_id}`, tipo: "ad", tema: "otro", llegada, vio_horas: null, ...x });
const cita = (id: string, client_id: string, created_at: string, status: string, source: string | null = null) => ({ id, client_id, created_at, status, source, servicios: ["Corte"] });
const r = resumirEmbudo(
  [e("56911111111", "A", "2027-01-01T12:00:00Z", { vio_horas: "2027-01-01T12:01:00Z" }), e("56911111111", "A", "2027-01-02T12:00:00Z"), e("56922222222", "A", "2027-01-01T12:00:00Z"), e("56933333333", "A", "2027-01-01T12:00:00Z", { tema: "curso" }), e("56922222222", "B", "2027-01-03T12:00:00Z")],
  [{ id: "c1", phone: "+56 9 1111 1111", created_at: "2027-01-01T12:05:00Z" }, { id: "c2", phone: "922222222", created_at: "2026-05-01T00:00:00Z" }],
  [cita("x1", "c1", "2027-01-01T12:05:00Z", "completed", "whatsapp_agente"), cita("x2", "c1", "2027-01-20T12:00:00Z", "completed"), cita("x3", "c2", "2027-01-04T12:00:00Z", "scheduled", "link"), cita("x4", "c2", "2026-12-31T12:00:00Z", "completed"), cita("x5", "c1", "2027-01-02T13:00:00Z", "cancelled")],
  [{ appointment_id: "x1", total: 17000 }, { appointment_id: "x1", total: 3000 }, { appointment_id: "x2", total: 99999 }, { appointment_id: "x4", total: 99999 }],
);
const A = r.find((x) => x.clave === "A")!, B = r.find((x) => x.clave === "B")!;
assert.deepEqual([A.escribieron, A.nuevos, A.curso, A.vieronHoras, A.reservaron, A.reservaronNuevos, A.reservas, A.porWhatsapp, A.atendidas, A.anuladas, A.plata], [3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 20000], "una persona cuenta una vez; fuera de 7 días o antes de llegar no cuenta");
assert.deepEqual([B.escribieron, B.nuevos, B.reservaron, B.pendientes, B.plata], [1, 0, 1, 1, 0], "la reserva es del último anuncio que tocó");
assert.deepEqual(A.servicios, [{ nombre: "Corte", reservados: 1 }]);

const T = Date.parse("2027-01-05T15:00:00Z"), hace = (min: number) => new Date(T - min * 60000).toISOString();
const est = { updated_at: hace(60), seguimiento_at: null as string | null }, vio = [{ direccion: "saliente", texto: "horas", created_at: hace(60) }, { direccion: "entrante", texto: "hora hoy", created_at: hace(60.1) }];
assert.equal(correspondeSeguimiento(est, vio, T), true);
assert.equal(correspondeSeguimiento({ ...est, updated_at: hace(20) }, vio, T), false, "todavía puede estar eligiendo");
assert.equal(correspondeSeguimiento({ ...est, updated_at: hace(400) }, vio, T), false);
assert.equal(correspondeSeguimiento({ ...est, seguimiento_at: hace(3000) }, vio, T), false, "uno solo");
assert.equal(correspondeSeguimiento(est, [{ direccion: "entrante", texto: "no gracias", created_at: hace(50) }, ...vio], T), false, "se despidió");
assert.equal(correspondeSeguimiento(est, [{ direccion: "saliente", texto: "[manual] hola", created_at: hace(30) }, ...vio], T), false, "lo atiende una persona");
assert.equal(correspondeSeguimiento(est, [{ direccion: "saliente", texto: "[pausa]", created_at: hace(30) }, ...vio], T), false);
assert.ok(horaDeSeguimiento(9 * 60) && !horaDeSeguimiento(21 * 60) && !horaDeSeguimiento(3 * 60));
console.log("OK embudo y recordatorio");
