import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Oti anota aquí lo que no supo responder, para que el equipo de re-booking vea qué piden los negocios.
// Solo guarda el texto, el negocio y el rol (nunca quién lo escribió). Nunca falla hacia la persona: si algo sale mal, se ignora.
const MAX_TEXTO = 300;

export async function POST(req: NextRequest) {
  const { userId, role, tenantId } = await getCurrentUserRoleAndTenant();
  if (!userId || !role || role === "client") return NextResponse.json({ ok: false }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const texto = String(body?.texto ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXTO);
  if (texto.length < 3) return NextResponse.json({ ok: false }, { status: 400 });
  const pagina = String(body?.pagina ?? "").slice(0, 80) || null;
  try {
    await createAdminSupabase().from("oti_sin_respuesta").insert({
      tenant_id: tenantId && tenantId !== "ALL" ? tenantId : null, rol: role, texto, pagina,
    });
  } catch { /* sin la migración 198 simplemente no se guarda */ }
  return NextResponse.json({ ok: true });
}
