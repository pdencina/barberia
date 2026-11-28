import { NextResponse } from "next/server";
import { createAdminSupabase, requireRole, resolveTenantForRequest } from "@/lib/supabase/server";
import { cargarInstantanea } from "@/lib/oti/instantanea";
import { construirChecklist } from "@/lib/configuracion-inicial";

export const dynamic = "force-dynamic";

// Checklist de configuracion inicial del negocio de quien pregunta (solo administrador; el negocio sale de la sesion). Solo LEE.
export async function GET() {
  const guard = await requireRole(["admin", "super_admin"]);
  if (!guard.ok) return guard.response;
  const { tenantId } = await resolveTenantForRequest(null);
  if (!tenantId || tenantId === "ALL") return NextResponse.json({ error: "Elige un negocio." }, { status: 400 });
  const sb = createAdminSupabase();
  const pasos = construirChecklist(await cargarInstantanea(sb, tenantId));
  const { data: t } = await sb.from("tenants").select("created_at").eq("id", tenantId).maybeSingle();
  return NextResponse.json({ pasos, creado: (t as any)?.created_at || null });
}
