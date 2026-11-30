// npx tsx scripts/test-diseno-agenda.ts
import assert from "node:assert/strict";
import { ajusteDeBanner } from "../src/lib/banner-ajuste";
import { cssMedidas, normalizarDiseno, normalizarPorPantalla, normalizarTarjetas, textoSobre, TARJETAS_DEFECTO, TEMAS } from "../src/lib/diseno-agenda";

const base = (v: unknown) => { const { tema, opacidad, movimiento } = normalizarDiseno(v); return { tema, opacidad, movimiento }; };
assert.deepEqual(base(null), { tema: "clasico", opacidad: 30, movimiento: true });
assert.deepEqual(base({ tema: "navidad" }), { tema: "navidad", opacidad: 60, movimiento: true });
assert.deepEqual(base({ tema: "navidad", opacidad: 500, movimiento: false }), { tema: "navidad", opacidad: 100, movimiento: false });
// Lo publicado antes (sin tarjetas ni fondo) se ve igual que hoy.
assert.deepEqual(normalizarDiseno({ tema: "navidad" }).tarjetas, TARJETAS_DEFECTO);
assert.equal(normalizarDiseno({ fondo: "x" }).fondo, null);
assert.equal(normalizarDiseno({ fondo: "dark" }).fondo, "dark");
const t = normalizarTarjetas({ forma: "recta", tamano: "gigante", colores: { principal: "#ABCDEF", tarjeta: "red;x" } });
assert.deepEqual([t.forma, t.tamano, t.colores.principal, t.colores.tarjeta], ["recta", "grande", "#ABCDEF", null]);
assert.equal(textoSobre("#FFFFFF"), "#111827");
assert.equal(textoSobre("#111111"), "#FFFFFF");
assert.equal(normalizarDiseno({ tema: "navidad", opacidad: 1 }).opacidad, 10);
assert.equal(normalizarDiseno({ tema: "no-existe" }).tema, "clasico");
assert.equal(new Set(TEMAS.map((t) => t.id)).size, TEMAS.length);
assert.ok(TEMAS.every((t) => t.id === "clasico" || (t.piezas.length > 0 && (!t.cae || t.piezas.some((p) => p.tipo === t.cae)))));
// Tamaños: sin cambios no se agrega ningún estilo; lo cambiado va solo en su pantalla.
assert.equal(cssMedidas(normalizarDiseno(null)), "");
const css = cssMedidas(normalizarDiseno({ medidas: { movil: { botones: 80, sepY: 2, sepX: 99, titulo: "x" } } }));
assert.ok(css.startsWith("@media (max-width:767px)") && !css.includes("min-width"));
assert.ok(css.includes("zoom:0.8") && css.includes("row-gap:2px") && css.includes("column-gap:32px") && !css.includes("rb-d-titulo"));
// Portada: lo guardado solo vale para la misma foto.
const g = { url: "a", movil: { x: -5, y: 80, zoom: 900 } };
assert.deepEqual(ajusteDeBanner(g, "a").movil, { x: 0, y: 80, zoom: 300 });
assert.deepEqual(ajusteDeBanner(g, "a").pc, { x: 50, y: 50, zoom: 100 });
assert.deepEqual(ajusteDeBanner(g, "b").movil, { x: 50, y: 50, zoom: 100 });
// Por pantalla: lo antiguo (un solo diseño) vale para las dos; lo nuevo se respeta por separado.
const antiguo = normalizarPorPantalla({ tema: "navidad", medidas: { movil: { botones: 80 } } });
assert.deepEqual(antiguo.movil, antiguo.pc);
assert.equal(antiguo.movil.medidas.movil.botones, 80);
const dos = normalizarPorPantalla({ movil: { tema: "navidad" }, pc: { tema: "clasico" } });
assert.deepEqual([dos.movil.tema, dos.pc.tema], ["navidad", "clasico"]);
assert.deepEqual(normalizarPorPantalla(dos), dos);
assert.ok(cssMedidas(normalizarDiseno({ medidas: { movil: { primero: 60 } } })).includes("width:60%"));
console.log("OK diseño de agenda");
