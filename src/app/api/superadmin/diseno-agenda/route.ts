import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { normalizarDiseno, TEMAS } from "@/lib/diseno-agenda";

export const dynamic = "force-dynamic";

// Cambia la decoración de la página de reservas de TODOS los negocios. Solo super_admin.
export async function PUT(req: NextRequest) {
  const { role } = await getCurrentUserRoleAndTenant();
  if (role !== "super_admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const body = await req.json().catch(() => null);
  if (!body || !TEMAS.some((t) => t.id === body.tema)) return NextResponse.json({ error: "Elige un diseño" }, { status: 400 });

  const value = normalizarDiseno(body);
  const { error } = await createAdminSupabase().from("platform_settings")
    .upsert({ key: "diseno_agenda", value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) {
    const falta = /platform_settings/.test(error.message) && /does not exist|schema cache/i.test(error.message);
    return NextResponse.json({ error: falta ? "Falta aplicar la migración 192" : error.message }, { status: falta ? 503 : 500 });
  }
  return NextResponse.json(value);
}
