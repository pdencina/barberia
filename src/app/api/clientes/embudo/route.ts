import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, isManagerLevel, resolveTenantForRequest } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/accounting";
import { todayInChile, dateStrOffset } from "@/lib/utils";
import { embudoPorOrigen, type EventoEmbudo } from "@/lib/embudo-origen";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { ok } = await isManagerLevel();
  if (!ok) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const { tenantId, denied } = await resolveTenantForRequest(req.nextUrl.searchParams.get("tenantId"));
  if (denied) return NextResponse.json({ error: "No autorizado para ese negocio" }, { status: 403 });
  if (!tenantId || tenantId === "ALL") return NextResponse.json({ origenes: [], variantes: [] });
  const desde = dateStrOffset(todayInChile(), -29);
  try {
    const supabase = createAdminSupabase();
    const eventos = await fetchAllRows<EventoEmbudo>(() =>
      supabase.from("booking_events").select("visit_id, campaign, campaign_id, medium, type, label").eq("tenant_id", tenantId).gte("created_at", `${desde}T00:00:00`).order("created_at").order("id"),
    );
    return NextResponse.json(embudoPorOrigen(eventos));
  } catch {
    return NextResponse.json({ error: "No se pudo calcular (revisa la migración 206)" }, { status: 500 });
  }
}
