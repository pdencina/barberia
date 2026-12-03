import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCallerForView } from "@/lib/supabase/server";
import { slugifyAd, AD_MEDIUMS } from "@/lib/ad-tracking";

// Campañas guardadas del negocio (solo admin, migración 205). Cada una tiene su link con utm_campaign propio.
export interface AdCampaign { id: string; name: string; slug: string; medium: string; created_at: string; meta_id?: string }

const MISSING = "Falta aplicar la migración 205 en la base de datos.";
const isMissing = (m: string) => /ad_campaigns|does not exist|schema cache/i.test(m);

async function adminOnly() {
  const c = await getCallerForView();
  if (!c.userId || (c.role !== "admin" && c.role !== "super_admin") || !c.tenantId || c.tenantId === "ALL") return null;
  return c;
}

function clean(list: unknown): AdCampaign[] {
  if (!Array.isArray(list)) return [];
  const mediums = new Set(AD_MEDIUMS.map((m) => m.value));
  const out: AdCampaign[] = [];
  const seen = new Set<string>();
  for (const raw of list.slice(0, 100)) {
    const name = String((raw as any)?.name || "").trim().slice(0, 80);
    const slug = slugifyAd(name);
    if (!name || !slug || seen.has(slug)) continue;
    seen.add(slug);
    const medium = mediums.has((raw as any)?.medium) ? (raw as any).medium : "paid";
    const id = String((raw as any)?.id || "").slice(0, 40) || Math.random().toString(36).slice(2, 10);
    const created_at = String((raw as any)?.created_at || "") || new Date().toISOString();
    const metaId = String((raw as any)?.meta_id || "").replace(/\D/g, "").slice(0, 25);
    out.push({ id, name, slug, medium, created_at, ...(metaId ? { meta_id: metaId } : {}) });
  }
  return out;
}

export async function GET() {
  const c = await adminOnly();
  if (!c) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const { data, error } = await createAdminSupabase().from("tenants").select("ad_campaigns").eq("id", c.tenantId!).maybeSingle();
  if (error) return NextResponse.json({ campaigns: [], error: isMissing(error.message) ? MISSING : error.message });
  return NextResponse.json({ campaigns: clean((data as any)?.ad_campaigns) });
}

export async function PUT(req: NextRequest) {
  const c = await adminOnly();
  if (!c) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const b = await req.json().catch(() => ({} as any));
  const campaigns = clean(b.campaigns);
  const { error } = await createAdminSupabase().from("tenants").update({ ad_campaigns: campaigns }).eq("id", c.tenantId!);
  if (error) return NextResponse.json({ error: isMissing(error.message) ? MISSING : error.message }, { status: 500 });
  return NextResponse.json({ campaigns });
}
