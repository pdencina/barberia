// Lo que hace que Mensajes se sienta inmediato: envío al tiro, sin duplicados, y no redibujar lo que no cambió. Ejecutar: npx tsx scripts/test-bandeja-vista.ts
import assert from "node:assert/strict";
import { alFinal, conPendientes, conservar, nuevoPendiente, yaLlego, type MensajeVista } from "../src/lib/agente/bandeja-vista";
let n = 0; const t = (m: string, f: () => void) => { f(); n++; console.log("OK " + m); };
const msg = (id: string, texto: string, min: number, direccion: "entrante" | "saliente" = "saliente"): MensajeVista => ({ id, direccion, tipo: "texto", texto, created_at: `2026-12-29T10:${String(min).padStart(2, "0")}:00+00:00` });
const base = [msg("1", "hola", 1, "entrante"), msg("2", "[manual] ok", 2)];
t("nada cambió: devuelve la misma lista", () => { const b = JSON.parse(JSON.stringify(base)); assert.equal(conservar(base, b, (x) => x.id), base); });
t("cambió uno: los demás conservan su objeto", () => { const b = JSON.parse(JSON.stringify(base)); b[1].texto = "x"; const r = conservar(base, b, (x) => x.id); assert.equal(r[0], base[0]); assert.notEqual(r[1], base[1]); });
t("cambió el orden: se nota", () => assert.notEqual(conservar(base, [base[1], base[0]], (x) => x.id), base));
t("se borró uno: se nota", () => assert.equal(conservar(base, [base[0]], (x) => x.id).length, 1));
t("el mensaje aparece al enviarlo", () => { const p = nuevoPendiente("a", " Te espero ", base, []); const l = conPendientes(base, [p], "a"); assert.equal(l.length, 3); assert.equal(l[2].texto, "[manual] Te espero"); });
t("no aparece en otra conversación", () => assert.equal(conPendientes(base, [nuevoPendiente("a", "x", base, [])], "b").length, 2));
t("un «ok» viejo no cuenta como el nuevo", () => assert.equal(yaLlego(nuevoPendiente("a", "ok", base, []), base), false));
t("cuando el servidor lo tiene, no sale dos veces", () => { const p = nuevoPendiente("a", "ok", base, []); assert.equal(conPendientes([...base, msg("3", "[manual] ok", 3)], [p], "a").length, 3); });
t("dos iguales seguidos: llega uno y el otro sigue en camino", () => {
  const p1 = nuevoPendiente("a", "ok", base, []), p2 = nuevoPendiente("a", "ok", base, [p1]);
  assert.equal(conPendientes([...base, msg("3", "[manual] ok", 3)], [p1, p2], "a").length, 4);
  assert.equal(conPendientes([...base, msg("3", "[manual] ok", 3), msg("4", "[manual] ok", 4)], [p1, p2], "a").length, 4);
});
t("el primero falla y el segundo sale: solo queda la falla", () => {
  const p1 = nuevoPendiente("a", "ok", base, []), p2 = nuevoPendiente("a", "ok", base, [p1]);
  const l = conPendientes([...base, msg("3", "[manual] ok", 3)], [{ ...p1, estado: "falla" }, { ...p2, estado: "enviado" }], "a");
  assert.equal(l.length, 4); assert.equal(l[3].id, p1.id);
});
t("una falla no desaparece sola", () => assert.equal(conPendientes([...base, msg("3", "[manual] ok", 3)], [{ ...nuevoPendiente("a", "ok", base, []), estado: "falla" }], "a").length, 4));
t("solo baja sola si se mira el final", () => { assert.ok(alFinal({ scrollTop: 900, scrollHeight: 1500, clientHeight: 560 })); assert.ok(!alFinal({ scrollTop: 300, scrollHeight: 1500, clientHeight: 560 })); });
console.log(`${n} pruebas OK`);
