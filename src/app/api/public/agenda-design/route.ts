import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { normalizarDiseno } from "@/lib/diseno-agenda";

export const dynamic = "force-dynamic";

// Decoración de la página de reservas (igual para todos los negocios). Solo lectura y sin datos privados.
export async function GET() {
  const { data } = await createAdminSupabase().from("platform_settings").select("value").eq("key", "diseno_agenda").maybeSingle();
  return NextResponse.json(normalizarDiseno((data as any)?.value));
}
