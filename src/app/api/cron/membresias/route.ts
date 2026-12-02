import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { cargarCredencialAbono } from "@/lib/deposit";
import { sincronizarSocio } from "@/lib/membresias-mp";

// Revisión diaria: pregunta a Mercado Pago por los socios pendientes, activos o atrasados
// (cobros mensuales, rechazos, cancelaciones, prepagos vencidos). Exige CRON_SECRET.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const sb = createAdminSupabase();
  const hace = new Date(Date.now() - 20 * 3600_000).toISOString();
  const { data: socios, error } = await sb.from("membership_members").select("*").in("status", ["pending", "active", "past_due"])
    .or(`last_checked_at.is.null,last_checked_at.lt.${hace}`).limit(300);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const tokens = new Map<string, string | null>();
  let revisados = 0;
  for (const s of socios || []) {
    // Pendientes de más de 3 días sin pago: se cierran para no ensuciar la lista.
    if (s.status === "pending" && Date.now() - new Date(s.created_at).getTime() > 3 * 86400_000) {
      await sb.from("membership_members").update({ status: "cancelled", last_checked_at: new Date().toISOString() }).eq("id", s.id);
      continue;
    }
    if (!tokens.has(s.tenant_id)) tokens.set(s.tenant_id, (await cargarCredencialAbono(sb, s.tenant_id)).token);
    const token = tokens.get(s.tenant_id);
    if (!token) continue;
    try { await sincronizarSocio(sb, token, s); revisados++; } catch (e: any) { console.error("[cron/membresias]", s.id, e?.message || e); }
  }
  return NextResponse.json({ ok: true, revisados });
}
