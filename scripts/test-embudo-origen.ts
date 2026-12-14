import assert from "node:assert";
import { embudoPorOrigen } from "../src/lib/embudo-origen";
import { canalDe } from "../src/lib/origen-nuevos";
import { varianteEntrada } from "../src/lib/variante-entrada";

const e = (visit_id: string, medium: string, campaign: string | null, type: string, label: string | null = null) => ({ visit_id, medium, campaign, campaign_id: null, type, label });
const r = embudoPorOrigen([
  e("a", "paid", "reel", "view", "rapida"), e("a", "paid", "reel", "step", "service"), e("a", "paid", "reel", "step", "confirmed"),
  e("b", "paid", null, "view"), e("c", "directo", null, "view"), e("c", "directo", null, "click", "Cómo llegar"),
]);
assert.deepStrictEqual(r.origenes.map((f) => [f.nombre, f.visitas, f.confirmed, f.mapa]), [["Anuncio pagado", 1, 1, 0], ["Instagram / Facebook", 1, 0, 0], ["Directo u otro", 1, 0, 1]]);
assert.deepStrictEqual(r.variantes.map((f) => [f.nombre, f.visitas]), [["Pantalla nueva", 1]]);
assert.strictEqual(canalDe({ utm_source: "meta", utm_medium: "paid", heard_from: "google" }), "Anuncio Meta");
assert.strictEqual(canalDe({ utm_source: "ig", utm_medium: "social" }), "Instagram / Facebook");
assert.strictEqual(canalDe({ heard_from: "google", utm_source: "ig" }), "Google Maps");
assert.strictEqual(varianteEntrada("?utm_source=meta&rb_v=rapida"), "rapida");
assert.strictEqual(varianteEntrada("?utm_source=meta"), null);
assert.strictEqual(varianteEntrada("?rb_v=rapida"), null);
console.log("OK");
