import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { negocioPorSlug, planesPublicos } from "@/lib/membresias-publico";

// GET pública: planes a la venta de un negocio (?slug=). Solo si el negocio activó las membresías.
export async function GET(req: NextRequest) {
  const sb = createAdminSupabase();
  const t = await negocioPorSlug(sb, new URL(req.url).searchParams.get("slug"));
  if (!t) return NextResponse.json({ error: "Negocio no encontrado" }, { status: 404 });
  if (!t.memberships_enabled) return NextResponse.json({ negocio: { name: t.name, logo_url: t.logo_url }, planes: [], cerrado: true });
  const { planes } = await planesPublicos(sb, t.id);
  return NextResponse.json({ negocio: { name: t.name, logo_url: t.logo_url, slug: t.slug }, planes });
}
