import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCallerForView } from "@/lib/supabase/server";
import { leerConfig, usoDelMes, TOPE_OTI } from "@/lib/oti/ia/uso";
import { hayLlave } from "@/lib/oti/ia/servidor";
import { mesChile } from "@/lib/agente/tokens-negocio";
import { chileDayBoundsUtc } from "@/lib/utils";

export const dynamic = "force-dynamic";

// Interruptor y contador de Oti inteligente. SOLO administrador. Que un negocio pueda usarlo («disponible») y su tope los decide re-booking
// (super admin), para que ningún negocio gaste IA sin autorización.
async function admin() {
  const c = await getCallerForView();
  if (!c.userId || (c.role !== "admin" && c.role !== "super_admin")) return { error: NextResponse.json({ error: "Solo administración" }, { status: 403 }) };
  if (!c.tenantId || c.tenantId === "ALL") return { error: NextResponse.json({ error: "Elige primero un negocio" }, { status: 400 }) };
  return { tenantId: c.tenantId, esSuper: c.role === "super_admin" };
}

export async function GET() {
  const a = await admin(); if ("error" in a) return a.error;
  const sb = createAdminSupabase(), cfg = await leerConfig(sb, a.tenantId);
  if (cfg.migracionPendiente) return NextResponse.json({ migracionPendiente: true });
  const desde = chileDayBoundsUtc(`${mesChile()}-01`).startUtc;
  const [uso, acciones, sin] = await Promise.all([
    usoDelMes(sb, a.tenantId),
    sb.from("oti_acciones").select("herramienta, estado").eq("tenant_id", a.tenantId).gte("created_at", desde).limit(1000),
    sb.from("oti_sin_respuesta").select("texto, created_at").eq("tenant_id", a.tenantId).order("created_at", { ascending: false }).limit(10),
  ]);
  const f = (acciones.data as any[]) || [], hechas = f.filter((x) => x.estado === "hecha"), por: Record<string, number> = {};
  for (const x of hechas) por[x.herramienta] = (por[x.herramienta] || 0) + 1;
  return NextResponse.json({
    disponible: cfg.disponible, activa: cfg.activa, tope: cfg.tope, esSuper: a.esSuper, llave: hayLlave(),
    preguntas: uso?.preguntas ?? 0, noEntendidas: uso?.noEntendidas ?? 0, tokens: uso?.tokens ?? 0,
    hechas: hechas.length, deshechas: f.filter((x) => x.estado === "deshecha").length, porTarea: por,
    ultimasSinEntender: ((sin.data as any[]) || []).map((x) => ({ texto: x.texto, fecha: x.created_at })),
  });
}

export async function PUT(req: NextRequest) {
  const a = await admin(); if ("error" in a) return a.error;
  const b = await req.json().catch(() => ({})), sb = createAdminSupabase(), cfg = await leerConfig(sb, a.tenantId);
  if (cfg.migracionPendiente) return NextResponse.json({ error: "Falta aplicar la migración 230." }, { status: 409 });
  const fila: Record<string, unknown> = { tenant_id: a.tenantId, updated_at: new Date().toISOString() };
  if (a.esSuper && typeof b.disponible === "boolean") { fila.disponible = b.disponible; if (!b.disponible) fila.ia_activa = false; }
  if (a.esSuper && Number.isInteger(b.tope) && b.tope >= 0 && b.tope <= TOPE_OTI * 10) fila.limite_tokens_mes = b.tope;
  if (typeof b.activa === "boolean") {
    if (b.activa && !(fila.disponible ?? cfg.disponible)) return NextResponse.json({ error: "Oti inteligente todavía no está disponible para tu negocio." }, { status: 403 });
    fila.ia_activa = b.activa;
  }
  const { error } = await sb.from("oti_config").upsert(fila, { onConflict: "tenant_id" });
  return error ? NextResponse.json({ error: "No se pudo guardar" }, { status: 500 }) : NextResponse.json({ ok: true });
}
