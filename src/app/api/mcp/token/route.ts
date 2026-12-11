import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { ACCESS_MS, REFRESH_MS, aleatorio, pkceOk, sha256 } from "@/lib/mcp/oauth";

// Intercambio de código por tokens (PKCE) y renovación. Los tokens se entregan una sola vez; aquí solo queda su huella.
export const dynamic = "force-dynamic";
const err = (e: string, status = 400) => NextResponse.json({ error: e }, { status, headers: { "cache-control": "no-store" } });

async function emitir(clientId: string, userId: string, tenantId: string) {
  const db = createAdminSupabase();
  const access = aleatorio(32), refresh = aleatorio(32);
  const ahora = Date.now();
  const { error } = await db.from("mcp_tokens").insert([
    { token_hash: sha256(access), kind: "access", client_id: clientId, user_id: userId, tenant_id: tenantId, expires_at: new Date(ahora + ACCESS_MS).toISOString() },
    { token_hash: sha256(refresh), kind: "refresh", client_id: clientId, user_id: userId, tenant_id: tenantId, expires_at: new Date(ahora + REFRESH_MS).toISOString() },
  ]);
  if (error) return err("server_error", 500);
  return NextResponse.json({ access_token: access, token_type: "Bearer", expires_in: ACCESS_MS / 1000, refresh_token: refresh, scope: "negocio" }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const f = new URLSearchParams(await req.text());
  const grant = f.get("grant_type");
  const db = createAdminSupabase();
  const clientId = f.get("client_id") || "";
  if (grant === "authorization_code") {
    const code = f.get("code") || "", verifier = f.get("code_verifier") || "", redirectUri = f.get("redirect_uri") || "";
    const { data } = await db.from("mcp_auth_codes").select("*").eq("code_hash", sha256(code)).maybeSingle();
    if (!data || data.used_at || new Date(data.expires_at).getTime() < Date.now() || data.client_id !== clientId || data.redirect_uri !== redirectUri || !pkceOk(verifier, data.code_challenge)) return err("invalid_grant");
    // Marcar usado primero y solo si seguía sin usar: un código sirve una sola vez.
    const { data: tomado } = await db.from("mcp_auth_codes").update({ used_at: new Date().toISOString() }).eq("code_hash", data.code_hash).is("used_at", null).select("code_hash");
    if (!tomado?.length) return err("invalid_grant");
    return emitir(clientId, data.user_id, data.tenant_id);
  }
  if (grant === "refresh_token") {
    const rt = f.get("refresh_token") || "";
    const { data } = await db.from("mcp_tokens").select("*").eq("token_hash", sha256(rt)).eq("kind", "refresh").maybeSingle();
    if (!data || data.revoked_at || new Date(data.expires_at).getTime() < Date.now() || data.client_id !== clientId) return err("invalid_grant");
    const { data: tomado } = await db.from("mcp_tokens").update({ revoked_at: new Date().toISOString() }).eq("token_hash", data.token_hash).is("revoked_at", null).select("token_hash");
    if (!tomado?.length) return err("invalid_grant");
    return emitir(clientId, data.user_id, data.tenant_id);
  }
  return err("unsupported_grant_type");
}
