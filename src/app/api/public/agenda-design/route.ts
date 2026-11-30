import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { claveDe, CLAVE_GENERAL, esUuid, normalizarPorPantalla } from "@/lib/diseno-agenda";

export const dynamic = "force-dynamic";

// Cómo se ve la página de reservas: el diseño propio del negocio si tiene; si no, el general. Solo lectura y sin datos privados.
export async function GET(req: NextRequest) {
  const tenant = req.nextUrl.searchParams.get("tenant");
  const claves = esUuid(tenant) ? [CLAVE_GENERAL, claveDe(tenant)] : [CLAVE_GENERAL];
  const { data } = await createAdminSupabase().from("platform_settings").select("key, value").in("key", claves);
  const de = (k: string) => (data as any[] | null)?.find((f) => f.key === k)?.value;
  const propio = esUuid(tenant) ? de(claveDe(tenant)) : null;
  return NextResponse.json(normalizarPorPantalla(propio && !propio.usarGeneral ? propio : de(CLAVE_GENERAL)));
}
