import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { aleatorio, redirectValido } from "@/lib/mcp/oauth";

// Registro dinámico de la aplicación (RFC 7591). Solo guarda nombre y direcciones de vuelta; no da ningún acceso por sí solo.
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  const uris: string[] = Array.isArray(b?.redirect_uris) ? b.redirect_uris.filter((u: any) => typeof u === "string" && redirectValido(u)).slice(0, 10) : [];
  if (!uris.length) return NextResponse.json({ error: "invalid_redirect_uri" }, { status: 400 });
  const clientId = `rb_${aleatorio(16)}`;
  const name = typeof b?.client_name === "string" ? b.client_name.slice(0, 80) : "Claude";
  const { error } = await createAdminSupabase().from("mcp_clients").insert({ client_id: clientId, client_name: name, redirect_uris: uris });
  if (error) return NextResponse.json({ error: "server_error" }, { status: 500 });
  return NextResponse.json({ client_id: clientId, client_name: name, redirect_uris: uris, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }, { status: 201 });
}
