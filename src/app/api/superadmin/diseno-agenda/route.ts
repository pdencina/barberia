import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { claveDe, CLAVE_GENERAL, esUuid, normalizarDiseno, normalizarPorPantalla, TEMAS } from "@/lib/diseno-agenda";

export const dynamic = "force-dynamic";

const errorDe = (message: string) => {
  const falta = /platform_settings/.test(message) && /does not exist|schema cache/i.test(message);
  return NextResponse.json({ error: falta ? "Falta aplicar la migración 192" : message }, { status: falta ? 503 : 500 });
};

// El diseño general y la lista de negocios que tienen uno propio. Solo super_admin.
export async function GET() {
  const { role } = await getCurrentUserRoleAndTenant();
  if (role !== "super_admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const sb = createAdminSupabase();
  const [{ data, error }, { data: tenants }] = await Promise.all([
    sb.from("platform_settings").select("key, value").like("key", `${CLAVE_GENERAL}%`),
    sb.from("tenants").select("id, name, slug").eq("active", true).order("name"),
  ]);
  if (error) return errorDe(error.message);
  const propios: Record<string, unknown> = {};
  let general: unknown = null;
  for (const f of (data as any[]) || []) {
    if (f.key === CLAVE_GENERAL) general = f.value;
    else if (f.key.startsWith(`${CLAVE_GENERAL}:`) && !f.value?.usarGeneral) propios[f.key.slice(CLAVE_GENERAL.length + 1)] = normalizarPorPantalla(f.value);
  }
  return NextResponse.json({ general: normalizarPorPantalla(general), propios, negocios: tenants || [] });
}

// Publica el diseño de UNA pantalla (celular o PC) del general o de un negocio ({tenantId}); la otra queda como está.
// Con {usarGeneral:true} el negocio vuelve al general. Solo super_admin.
export async function PUT(req: NextRequest) {
  const { role } = await getCurrentUserRoleAndTenant();
  if (role !== "super_admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const tenantId = body?.tenantId;
  if (tenantId !== undefined && tenantId !== null && !esUuid(tenantId)) return NextResponse.json({ error: "Negocio no válido" }, { status: 400 });
  const volver = !!tenantId && body?.usarGeneral === true;
  const pantalla = body?.pantalla;
  if (!volver && ((pantalla !== "movil" && pantalla !== "pc") || !TEMAS.some((t) => t.id === body?.diseno?.tema))) return NextResponse.json({ error: "Recarga la página y elige un diseño" }, { status: 400 });

  const sb = createAdminSupabase();
  const clave = tenantId ? claveDe(tenantId) : CLAVE_GENERAL;
  let value: object = { usarGeneral: true };
  if (!volver) {
    // Se parte de lo publicado (el negocio sin diseño propio parte del general) y se reemplaza solo la pantalla pedida.
    const { data, error: leer } = await sb.from("platform_settings").select("key, value").in("key", tenantId ? [CLAVE_GENERAL, clave] : [CLAVE_GENERAL]);
    if (leer) return errorDe(leer.message);
    const de = (k: string) => (data as any[] | null)?.find((f) => f.key === k)?.value;
    const actual = de(clave) && !de(clave).usarGeneral ? de(clave) : de(CLAVE_GENERAL);
    value = { ...normalizarPorPantalla(actual), [pantalla]: normalizarDiseno(body.diseno) };
  }
  const { error } = await sb.from("platform_settings").upsert({ key: clave, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) return errorDe(error.message);
  return NextResponse.json({ ok: true });
}
