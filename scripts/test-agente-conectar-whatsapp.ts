// npx tsx scripts/test-agente-conectar-whatsapp.ts — conexión de un número propio y token por negocio, sin red.
import assert from "node:assert/strict";
import { randomBytes } from "crypto";
process.env.SECRET_BOX_KEY = randomBytes(32).toString("base64");
process.env.WHATSAPP_ACCESS_TOKEN = "TOKEN_GLOBAL";
import { encryptSecret } from "../src/lib/secret-box";
import { tokenDesdeCifrado, tokenMeta } from "../src/lib/agente/token-meta";
import { esIdMeta, canjearCodigo, numeroEnCuenta, activarNumero } from "../src/lib/agente/conectar-whatsapp";

(async () => {
  assert.equal(tokenDesdeCifrado(null), "TOKEN_GLOBAL", "sin token propio = el de siempre (Levels)");
  assert.equal(tokenDesdeCifrado(encryptSecret("TOKEN_B")), "TOKEN_B", "negocio conectado usa su token");
  assert.equal(tokenDesdeCifrado("basura"), "TOKEN_GLOBAL");
  assert.equal(tokenMeta({ token: "TOKEN_B" }), "TOKEN_B"); assert.equal(tokenMeta({}), "TOKEN_GLOBAL");
  assert.ok(esIdMeta("1489112280946919")); assert.ok(!esIdMeta("12;drop")); assert.ok(!esIdMeta(123));

  const llamadas: string[] = [];
  const f = async (url: string) => { llamadas.push(url);
    if (url.includes("oauth/access_token")) return { ok: true, json: async () => ({ access_token: "TOKEN_B" }) };
    if (url.includes("/phone_numbers")) return { ok: true, json: async () => ({ data: [{ id: "111111" }] }) };
    return { ok: true, json: async () => ({ success: true }) }; };
  const d = { fetch: f as any, version: "v25.0", appId: "1", appSecret: "s" };
  assert.equal(await canjearCodigo("abc", d), "TOKEN_B");
  assert.ok(await numeroEnCuenta("TOKEN_B", "999999", "111111", d));
  assert.ok(!(await numeroEnCuenta("TOKEN_B", "999999", "222222", d)), "número ajeno a la cuenta se rechaza");
  assert.ok(await activarNumero("TOKEN_B", "999999", "111111", "123456", d));
  assert.ok(llamadas.some((u) => u.endsWith("/999999/subscribed_apps")) && llamadas.some((u) => u.endsWith("/111111/register")));
  const malo = { ...d, fetch: (async () => ({ ok: false, json: async () => ({}) })) as any };
  assert.equal(await canjearCodigo("abc", malo), null);
  console.log("OK conectar WhatsApp");
})();
