import assert from "node:assert";
import { numeroWhatsApp } from "../src/lib/telefono-wa";

const n = (t: string) => { const r = numeroWhatsApp(t); return r.ok ? r.numero : null; };
for (const t of ["912345678", "+56 9 1234 5678", "56912345678", "0912345678"]) assert.strictEqual(n(t), "56912345678", t);
assert.strictEqual(n("99453456"), "56999453456");
assert.ok(numeroWhatsApp("99453456").aviso);
assert.strictEqual(n("+54 9 11 2345 6789"), "5491123456789");
for (const t of ["", "1234567", "5691234567", "569123456789"]) assert.strictEqual(n(t), null, t);
console.log("OK teléfonos para WhatsApp");
