import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { CODE_MS, aleatorio, esc, esClienteDocumento, firmaConsentimiento, firmaOk, redirectValido, sha256 } from "@/lib/mcp/oauth";

// Pantalla donde la persona autoriza a Claude (Duet) a leer los datos de SU negocio.
// Solo administración. El negocio sale de la sesión, nunca de la petición.
export const dynamic = "force-dynamic";

const html = (cuerpo: string, status = 200) => new NextResponse(
  `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Conectar con re-booking</title>
<style>body{font-family:system-ui,sans-serif;background:#f6f7f8;margin:0;display:grid;place-items:center;min-height:100vh;padding:16px}main{background:#fff;max-width:440px;width:100%;border-radius:20px;padding:28px;box-shadow:0 4px 24px #0001}h1{font-size:20px;margin:0 0 8px}p,li{color:#444;font-size:14px;line-height:1.5}ul{padding-left:18px}button{border:0;border-radius:999px;padding:12px 20px;font-weight:700;font-size:15px;cursor:pointer}.ok{background:#0f8b8d;color:#fff}.no{background:#eee;color:#333;margin-left:8px}</style></head><body><main>${cuerpo}</main></body></html>`,
  { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY" } });

async function cliente(clientId: string, redirectUri: string): Promise<{ nombre: string } | null> {
  const db = createAdminSupabase();
  const { data } = await db.from("mcp_clients").select("client_name, redirect_uris").eq("client_id", clientId).maybeSingle();
  if (data) return (data.redirect_uris || []).includes(redirectUri) ? { nombre: data.client_name || "Claude" } : null;
  if (esClienteDocumento(clientId)) {
    try {
      const r = await fetch(clientId, { headers: { accept: "application/json" }, cache: "no-store" });
      const d = await r.json();
      if (d?.client_id === clientId && Array.isArray(d.redirect_uris) && d.redirect_uris.includes(redirectUri) && redirectValido(redirectUri)) return { nombre: String(d.client_name || "Claude").slice(0, 80) };
    } catch { /* no se pudo leer el documento */ }
  }
  return null;
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const clientId = q.get("client_id") || "", redirectUri = q.get("redirect_uri") || "", state = q.get("state") || "";
  const challenge = q.get("code_challenge") || "";
  if (q.get("response_type") !== "code" || q.get("code_challenge_method") !== "S256" || !challenge || !redirectValido(redirectUri)) return html("<h1>Solicitud no válida</h1><p>Vuelve a intentar la conexión desde Claude.</p>", 400);
  const c = await cliente(clientId, redirectUri);
  if (!c) return html("<h1>Aplicación no reconocida</h1><p>Vuelve a intentar la conexión desde Claude.</p>", 400);

  const quien = await getCurrentUserRoleAndTenant();
  if (!quien.userId) {
    // Sin sesión: se va al inicio de sesión y se vuelve aquí.
    const volver = `${req.nextUrl.pathname}${req.nextUrl.search}`;
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(volver)}`, req.url));
  }
  if ((quien.role !== "admin" && quien.role !== "super_admin") || !quien.tenantId) return html("<h1>Solo administración</h1><p>Esta conexión solo la puede autorizar el administrador del negocio.</p>", 403);
  const { data: t } = await createAdminSupabase().from("tenants").select("name").eq("id", quien.tenantId).maybeSingle();
  const firma = firmaConsentimiento([quien.userId, quien.tenantId, clientId, redirectUri, challenge, state]);
  const oculto = (n: string, v: string) => `<input type="hidden" name="${n}" value="${esc(v)}">`;
  return html(`<h1>Conectar ${esc(c.nombre)} con re-booking</h1>
<p><b>${esc(c.nombre)}</b> podrá <b>ver</b> estos datos de <b>${esc(t?.name || "tu negocio")}</b>:</p>
<ul><li>Citas, ventas y caja del día</li><li>Clientes (nombre y contacto)</li><li>Chats de WhatsApp y cómo va el agente</li></ul>
<p>No puede cobrar, devolver dinero, ni enviar mensajes a clientes. Puedes desconectarlo cuando quieras.</p>
<form method="post" action="/api/mcp/authorize">${oculto("client_id", clientId)}${oculto("redirect_uri", redirectUri)}${oculto("code_challenge", challenge)}${oculto("state", state)}${oculto("firma", firma)}
<button class="ok" name="decision" value="si">Autorizar</button><button class="no" name="decision" value="no">Cancelar</button></form>`);
}

export async function POST(req: NextRequest) {
  const f = await req.formData();
  const g = (k: string) => String(f.get(k) || "");
  const clientId = g("client_id"), redirectUri = g("redirect_uri"), challenge = g("code_challenge"), state = g("state");
  const quien = await getCurrentUserRoleAndTenant();
  if (!quien.userId || !quien.tenantId || (quien.role !== "admin" && quien.role !== "super_admin")) return html("<h1>Sesión vencida</h1><p>Vuelve a intentar la conexión desde Claude.</p>", 403);
  if (!firmaOk([quien.userId, quien.tenantId, clientId, redirectUri, challenge, state], g("firma"))) return html("<h1>Solicitud no válida</h1><p>Vuelve a intentar la conexión desde Claude.</p>", 400);
  if (!(await cliente(clientId, redirectUri))) return html("<h1>Aplicación no reconocida</h1>", 400);
  const destino = new URL(redirectUri);
  if (state) destino.searchParams.set("state", state);
  if (g("decision") !== "si") { destino.searchParams.set("error", "access_denied"); return NextResponse.redirect(destino, 303); }
  const code = aleatorio(32);
  const { error } = await createAdminSupabase().from("mcp_auth_codes").insert({
    code_hash: sha256(code), client_id: clientId, user_id: quien.userId, tenant_id: quien.tenantId, redirect_uri: redirectUri, code_challenge: challenge, expires_at: new Date(Date.now() + CODE_MS).toISOString(),
  });
  if (error) { destino.searchParams.set("error", "server_error"); return NextResponse.redirect(destino, 303); }
  destino.searchParams.set("code", code);
  return NextResponse.redirect(destino, 303);
}
