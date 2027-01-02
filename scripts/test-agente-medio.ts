// Las imágenes de los clientes se tienen que poder abrir (Nico, 1 ene 2027). npx tsx scripts/test-agente-medio.ts
import assert from "node:assert/strict";
import { urlDeMetaPermitida } from "../src/lib/agente/medio-meta";
assert.equal(urlDeMetaPermitida("https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1&ext=2&hash=a"), true);
assert.equal(urlDeMetaPermitida("https://scontent.xx.fbcdn.net/v/t1/a.jpg"), true);
for (const mala of ["http://lookaside.fbsbx.com/x", "https://fbsbx.com.evil.cl/x", "https://evilfbsbx.com/x", "https://evil.cl/?u=https://lookaside.fbsbx.com/", "", undefined, null]) assert.equal(urlDeMetaPermitida(mala), false, String(mala));
console.log("medio de meta: OK");
