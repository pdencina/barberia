// Vercel comprime el código del servidor y puede duplicar las barras de una regla armada con texto (30 dic. 2026: los botones de día y hora llegaban como "d_2027-01-03").
import assert from "node:assert";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";

const swc = require("next/dist/build/swc");
const archivos = execSync("grep -rlE 'RegExp\\(' src --include='*.ts' --include='*.tsx'").toString().trim().split("\n");
const dobles = (s: string) => (s.match(/\\\\\\\\[dwsbDWSB.?*+()[\]{}|$^/]/g) ?? []).length;

(async () => {
  if (swc.loadBindings) await swc.loadBindings();
  for (const f of archivos) {
    const js = ts.transpileModule(readFileSync(f, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    const min = await swc.minify(js, { compress: true, mangle: true, module: true });
    assert(dobles(min.code) <= dobles(js), `${f}: al comprimir, una regla queda con barras dobles. Escríbela como literal /.../`);
  }
  console.log(`OK: ${archivos.length} archivos con reglas, ninguna cambia al comprimir.`);
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
