import { leerInfoNegocio } from "@/lib/tenant-info";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant, resolveTenantForRequest } from "@/lib/supabase/server";

// GET: Get tenant info + plan features for the current user's tenant
//
// SEGURIDAD (25-sep): esta ruta confiaba directo en el tenantId de la URL sin verificar
// que perteneciera al usuario logueado (mismo patron inseguro ya corregido en otras ~21
// rutas) — cualquier usuario autenticado podia leer nombre/plan/estado de prueba/tema de
// CUALQUIER negocio con solo cambiar el tenantId en la peticion. Ahora se resuelve contra
// el negocio real del usuario (o el override activo, si es super_admin).
export async function GET(req: NextRequest) {
  const supabase = createAdminSupabase();
  const { searchParams } = new URL(req.url);
  const { tenantId } = await resolveTenantForRequest(searchParams.get("tenantId"));

  if (!tenantId || tenantId === "ALL") {
    return NextResponse.json({ tenant: null, features: [] });
  }

  const { userId } = await getCurrentUserRoleAndTenant();
  return NextResponse.json((await leerInfoNegocio(supabase, tenantId, userId)) ?? { tenant: null, features: [] });
}
