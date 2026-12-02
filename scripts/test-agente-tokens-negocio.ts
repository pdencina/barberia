// npx tsx scripts/test-agente-tokens-negocio.ts — tokens y tope por negocio, sin base de datos.
import assert from "node:assert/strict";
import { tokensDeRespuesta, topeAlcanzado, sinTokens, anotarTokens, TOPE_TOKENS_POR_DEFECTO } from "../src/lib/agente/tokens-negocio";

assert.deepEqual(tokensDeRespuesta({ usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 50 } }), { entrada: 150, salida: 20 });
assert.equal(tokensDeRespuesta({}), null);
assert.equal(topeAlcanzado(499_999, undefined), false);
assert.equal(topeAlcanzado(TOPE_TOKENS_POR_DEFECTO, null), true);
assert.equal(topeAlcanzado(10, 10), true);

// Base falsa con dos negocios: el gasto de uno nunca corta al otro.
const filas: Record<string, { tokens_entrada: number; tokens_salida: number }> = {};
const topes: Record<string, number> = { A: 1000, B: 1000 };
const db: any = {
  from(tabla: string) {
    const f: any = {}; const q: any = { select: () => q, eq: (k: string, v: string) => { f[k] = v; return q },
      maybeSingle: async () => tabla === "agent_ia_tokens" ? { data: filas[f.tenant_id] ?? null, error: null } : { data: { limite_tokens_mes: topes[f.tenant_id] }, error: null } };
    return q;
  },
  async rpc(_n: string, a: any) { const r = filas[a.p_tenant] ??= { tokens_entrada: 0, tokens_salida: 0 }; r.tokens_entrada += a.p_entrada; r.tokens_salida += a.p_salida; return {}; },
};
(async () => {
  await anotarTokens(db, "A", { usage: { input_tokens: 900, output_tokens: 200 } });
  assert.equal(await sinTokens(db, "A"), true, "A llegó a su tope");
  assert.equal(await sinTokens(db, "B"), false, "B no se ve afectado por A");
  const sinMigracion: any = { from: () => { const q: any = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: { code: "42P01" } }) }; return q; } };
  assert.equal(await sinTokens(sinMigracion, "A"), false, "sin la 202 no corta");
  console.log("OK tokens por negocio");
})();
