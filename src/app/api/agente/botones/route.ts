import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, resolveTenantForRequest, isManagerLevel } from "@/lib/supabase/server";
import { botonesValidos, MAX_BOTONES, MAX_TITULO } from "@/lib/agente/menu-propio";

export const dynamic = "force-dynamic";
const falta = (e: any) => !!e && ["42703", "PGRST204"].includes(e.code);

async function negocio(req: NextRequest) {
  const g = await isManagerLevel();
  if (!g.ok || g.role === "receptionist") return { error: NextResponse.json({ error: "Solo administración" }, { status: 403 }) };
  const { tenantId, denied } = await resolveTenantForRequest(req.nextUrl.searchParams.get("tenantId"));
  if (denied || !tenantId || tenantId === "ALL") return { error: NextResponse.json({ error: "Negocio no válido" }, { status: 400 }) };
  return { tenantId };
}

// Botones propios del menú de WhatsApp de ESTE negocio (el de la sesión; nunca uno enviado por el navegador sin verificar).
export async function GET(req: NextRequest) {
  const c = await negocio(req); if ("error" in c) return c.error;
  const r = await createAdminSupabase().from("agent_whatsapp_settings").select("botones_menu").eq("tenant_id", c.tenantId).maybeSingle();
  if (r.error) return falta(r.error) ? NextResponse.json({ error: "Falta aplicar la migración 203" }, { status: 409 }) : NextResponse.json({ error: "No se pudo leer" }, { status: 500 });
  return NextResponse.json({ conectado: !!r.data, botones: botonesValidos(r.data?.botones_menu) });
}

export async function PUT(req: NextRequest) {
  const c = await negocio(req); if ("error" in c) return c.error;
  const body = await req.json().catch(() => null);
  const raw = Array.isArray(body?.botones) ? body.botones : null;
  if (!raw || raw.length > MAX_BOTONES) return NextResponse.json({ error: `Máximo ${MAX_BOTONES} botones` }, { status: 400 });
  const botones = botonesValidos(raw);
  if (botones.length !== raw.length) return NextResponse.json({ error: `Cada botón necesita un nombre de 1 a ${MAX_TITULO} letras` }, { status: 400 });
  const r = await createAdminSupabase().from("agent_whatsapp_settings").update({ botones_menu: botones.length ? botones : null }).eq("tenant_id", c.tenantId).select("tenant_id");
  if (r.error) return falta(r.error) ? NextResponse.json({ error: "Falta aplicar la migración 203" }, { status: 409 }) : NextResponse.json({ error: "No se pudo guardar" }, { status: 500 });
  if (!r.data?.length) return NextResponse.json({ error: "Este negocio todavía no tiene su WhatsApp conectado" }, { status: 409 });
  return NextResponse.json({ ok: true, botones });
}
