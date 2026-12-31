import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { LIMITE_INASISTENCIAS, politicaDesde, fichasDelContacto, contarInasistencias } from "@/lib/inasistencias";
import { aHoraPared } from "@/lib/cancel-reasons";

export const dynamic = "force-dynamic";

/** Solo administración y recepción, y solo fichas de su negocio. */
async function acceso(id: string) {
  const s = await getCurrentUserRoleAndTenant();
  if (!s.userId || !["admin", "super_admin", "receptionist"].includes(s.role ?? "")) return { error: NextResponse.json({ error: "No autorizado" }, { status: 403 }) };
  const db = createAdminSupabase();
  const c = await db.from("clients").select("id, tenant_id, phone, email").eq("id", id).maybeSingle();
  if (!c.data || (s.role !== "super_admin" && c.data.tenant_id !== s.tenantId)) return { error: NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 }) };
  const ids = await fichasDelContacto(db, c.data.tenant_id, c.data);
  return { db, tenantId: c.data.tenant_id as string, ids: ids.length ? ids : [id] };
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const a = await acceso(params.id); if ("error" in a) return a.error;
  const desde = await politicaDesde(a.db, a.tenantId);
  const numero = desde ? await contarInasistencias(a.db, a.tenantId, a.ids, desde) : 0;
  return NextResponse.json({ activa: !!desde, numero, bloqueado: numero >= LIMITE_INASISTENCIAS });
}

/** «Permitir reservar»: parte la cuenta de cero. */
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const a = await acceso(params.id); if ("error" in a) return a.error;
  const r = await a.db.from("clients").update({ no_show_unblocked_at: aHoraPared(new Date()).toISOString() }).eq("tenant_id", a.tenantId).in("id", a.ids);
  if (r.error) return NextResponse.json({ error: "No se pudo desbloquear" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
