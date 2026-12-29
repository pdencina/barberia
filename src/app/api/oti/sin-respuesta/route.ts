import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCallerForView } from "@/lib/supabase/server";
import { anotarNoEntendida } from "@/lib/oti/ia/uso";

export const dynamic = "force-dynamic";

// Oti (con reglas) anota aquí lo que no supo responder, para mejorarlo con lo que de verdad piden los negocios. Solo texto sin teléfonos,
// correos ni RUT, el negocio y el rol; nunca quién lo escribió. Si falla, se ignora: la persona no se entera.
export async function POST(req: NextRequest) {
  const { userId, role, tenantId } = await getCallerForView();
  if (!userId || !role || role === "client") return NextResponse.json({ ok: false }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  await anotarNoEntendida(createAdminSupabase(), { tenantId, rol: role, texto: body?.texto, pagina: body?.pagina });
  return NextResponse.json({ ok: true });
}
