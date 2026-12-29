import assert from "node:assert/strict";
import { extraerHistorial, pedirSincronizacion } from "../src/lib/agente/historial-coexistencia";

const ahora = Date.parse("2026-12-28T12:00:00Z"), seg = (dias: number) => String(Math.floor(ahora / 1000 - dias * 86400));
const msg = (from: string, dias: number, extra: any = { type: "text", text: { body: "Hola" } }) => ({ from, timestamp: seg(dias), ...extra });
const payload = { object: "whatsapp_business_account", entry: [{ changes: [{ field: "history", value: {
  metadata: { phone_number_id: "106540352242922" },
  history: [{ threads: [{ id: "56911111111", messages: [msg("56911111111", 1), msg("56942666172", 1, { type: "image" }), msg("56911111111", 40), msg("56911111111", 1, { type: "revoke" })] }] }],
} }] }] };

(async () => {
  const [lote] = extraerHistorial(payload, ahora);
  assert.equal(lote.mensajes.length, 2, "solo lo reciente y sin borrados");
  assert.deepEqual(lote.mensajes.map((m) => [m.delNegocio, m.texto]), [[false, "Hola"], [true, "[imagen]"]]);
  assert.deepEqual(extraerHistorial({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "history", value: { metadata: { phone_number_id: "106540352242922" }, history: [{ errors: [{ code: 2593109 }] }] } }] }] }, ahora), []);
  const pedidos: string[] = [];
  assert.equal(await pedirSincronizacion("t", "123456", { version: "v25.0", fetch: async (_u, o) => { pedidos.push(JSON.parse(o.body).sync_type); return { ok: true }; } }), true);
  assert.deepEqual(pedidos, ["smb_app_state_sync", "history"]);
  assert.equal(await pedirSincronizacion("t", "123456", { version: "v25.0", fetch: async () => { throw new Error("red"); } }), false);
  console.log("OK historial");
})();
