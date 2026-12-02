// Empates en "primer profesional disponible": no debe ganar siempre el mismo (caso Bastian, dic 2026).
import assert from "node:assert/strict";
import { rankCandidates, type RuleConfig } from "../src/lib/booking-rules";

const cfg: RuleConfig = { rule: "least_agenda", priorityIds: [], targets: {} };
const ids = ["2fa20d01-enzo", "21b51bcd-nico", "1fd763ea-javier", "936136d9-bastian", "efb0cc35-felipe"];
const cands = ids.map((id) => ({ id, appointments: 0 }));
let ok = 0;
const t = (n: string, f: () => void) => { f(); ok++; console.log("ok -", n); };

t("el de menos citas sigue ganando", () => {
  const c = cands.map((x) => ({ ...x, appointments: x.id.includes("bastian") ? 0 : 2 }));
  assert.equal(rankCandidates(c, cfg, { allProIds: ids, autoCounts: {}, date: "2026-12-09" })[0].id, "936136d9-bastian");
});
t("en empate gana quien tuvo menos reservas automaticas en la semana", () => {
  const auto = Object.fromEntries(ids.map((id) => [id, id.includes("bastian") ? 0 : 3]));
  assert.equal(rankCandidates(cands, cfg, { allProIds: ids, autoCounts: auto, date: "2026-12-09" })[0].id, "936136d9-bastian");
});
t("mismo dia = misma eleccion (estable)", () => {
  const a = rankCandidates(cands, cfg, { allProIds: ids, autoCounts: {}, date: "2026-12-09" })[0].id;
  const b = rankCandidates([...cands].reverse(), cfg, { allProIds: ids, autoCounts: {}, date: "2026-12-09" })[0].id;
  assert.equal(a, b);
});
t("con empate total, a lo largo de un mes todos ganan algun dia", () => {
  const ganadores = new Set<string>();
  for (let d = 1; d <= 31; d++) {
    const date = `2026-12-${String(d).padStart(2, "0")}`;
    ganadores.add(rankCandidates(cands, cfg, { allProIds: ids, autoCounts: {}, date })[0].id);
  }
  assert.equal(ganadores.size, ids.length, `ganaron solo: ${Array.from(ganadores).join(", ")}`);
});
console.log(`\n${ok} pruebas OK`);
