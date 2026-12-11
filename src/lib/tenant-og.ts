// Vista previa del link de reservas (WhatsApp, Instagram, etc.): al enviar re-booking.cl/<negocio> sale el banner,
// el nombre y la descripción DEL NEGOCIO, más el logo chico de re-booking. Solo lee datos públicos del negocio.
import type { Metadata } from "next";
import { createAdminSupabase } from "@/lib/supabase/server";

const BASE = "https://www.re-booking.cl";
const norm = (s: string) => s.replace(/-/g, "").toLowerCase();
const abs = (u?: string | null) => (u ? (u.startsWith("http") ? u : `${BASE}${u.startsWith("/") ? "" : "/"}${u}`) : null);

export async function tenantMetadata(slug: string, path?: string): Promise<Metadata> {
  try {
    const supabase = createAdminSupabase();
    let t: any = (await supabase.from("tenants").select("name, slug, banner_url, logo_url, description").eq("slug", slug).eq("active", true).maybeSingle()).data;
    if (!t) {
      const { data: all } = await supabase.from("tenants").select("name, slug, banner_url, logo_url, description").eq("active", true);
      t = (all || []).find((x: any) => norm(x.slug || "") === norm(slug)) || null;
    }
    if (!t) return {};
    const title = `${t.name} | Agenda tu hora online`;
    const description = (t.description && String(t.description).trim().slice(0, 200)) || `Reserva tu hora en ${t.name}. Rápido, sin llamadas y con confirmación al instante.`;
    const imagen = abs(t.banner_url) || abs(t.logo_url);
    const url = `${BASE}/${t.slug}${path || ""}`;
    return {
      metadataBase: new URL(BASE),
      title,
      description,
      icons: { icon: [{ url: `${BASE}/logo-icon.png`, sizes: "512x512", type: "image/png" }], apple: `${BASE}/logo-icon-circle.png` },
      openGraph: { type: "website", siteName: "re-booking", locale: "es_CL", url, title, description, images: imagen ? [{ url: imagen, width: 1200, height: 630, alt: t.name }] : undefined },
      twitter: { card: imagen ? "summary_large_image" : "summary", title, description, images: imagen ? [imagen] : undefined },
    };
  } catch {
    return {};
  }
}
