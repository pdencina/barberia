import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, requireRole, resolveTenantForRequest } from "@/lib/supabase/server";
import { cargarInstantanea } from "@/lib/oti/instantanea";
import { construirChecklist } from "@/lib/configuracion-inicial";
import { guiaAbono, guiaNegocio, guiaTerminal, type Guia } from "@/lib/guia-pasos";
import { cargarCredencialAbono } from "@/lib/deposit";
import { planPermite } from "@/lib/plan-access";

export const dynamic = "force-dynamic";

// Lo que le falta configurar al negocio (solo administrador). Solo LEE; no devuelve ninguna llave.
export async function GET(req: NextRequest) {
  const guard = await requireRole(["admin", "super_admin"]);
  if (!guard.ok) return guard.response;
  const { tenantId } = await resolveTenantForRequest(req.nextUrl.searchParams.get("tenantId"));
  if (!tenantId || tenantId === "ALL") return NextResponse.json({ error: "Elige un negocio." }, { status: 400 });
  const sb = createAdminSupabase();

  const guias: Guia[] = [guiaNegocio(construirChecklist(await cargarInstantanea(sb, tenantId)))];
  const { data: t } = await sb.from("tenants").select("plan").eq("id", tenantId).maybeSingle();
  // Terminal y abonos son de planes con integraciones de pago: a los demás no se les pide.
  if (planPermite((t as any)?.plan, "cobrosOnline")) {
    const [ajustes, maquinas] = await Promise.all([
      sb.from("tenant_settings").select("mp_access_token, card_payment_provider, deposit_enabled").eq("tenant_id", tenantId).maybeSingle(),
      sb.from("mp_terminals").select("device_id").eq("tenant_id", tenantId).eq("active", true),
    ]);
    if (!ajustes.error && !maquinas.error) {
      const dispositivos = ((maquinas.data as any[]) || []).map((m) => m.device_id);
      let cobros = 0;
      if (dispositivos.length) {
        const { count } = await sb.from("mp_payment_intents").select("id", { count: "exact", head: true }).in("device_id", dispositivos);
        cobros = count || 0;
      }
      const a = ajustes.data as any;
      const terminal = guiaTerminal({ tokenGuardado: !!a?.mp_access_token, proveedor: a?.card_payment_provider || null, maquinas: dispositivos.length, cobros });
      if (terminal) guias.push(terminal);
      const { token } = await cargarCredencialAbono(sb, tenantId).catch(() => ({ token: null }));
      guias.push(guiaAbono({ activado: !!a?.deposit_enabled, conectado: !!token }));
    }
  }
  return NextResponse.json({ guias });
}
