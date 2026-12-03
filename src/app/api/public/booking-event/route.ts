import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { parseUserAgent } from "@/lib/embudo";
import { slugifyAd } from "@/lib/ad-tracking";

// Recibe lo que hace una visita de campaña en la página de reservas (migración 206). Anónimo: sin IP ni datos personales.
// Acepta un evento o una lista corta (envío al salir de la página). Nunca falla hacia el navegador.
const TIPOS = new Set(["view", "step", "click", "time"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({} as any));
  const tenant = String(b.tenant || "");
  const visit = String(b.visit || "");
  if (!UUID.test(tenant) || !/^[a-f0-9]{16,40}$/.test(visit)) return NextResponse.json({ ok: false }, { status: 400 });
  const campaign = slugifyAd(String(b.campaign || "")) || null;
  const campaignId = /^[0-9a-z_-]{1,40}$/i.test(String(b.campaignId || "")) ? String(b.campaignId) : null;
  const medium = slugifyAd(String(b.medium || ""), 30) || null;
  if (!campaign && !campaignId && !medium) return NextResponse.json({ ok: false }); // solo visitas de campaña
  const lista = (Array.isArray(b.events) ? b.events : [b]).slice(0, 30);
  const ua = parseUserAgent(req.headers.get("user-agent") || "");
  let city = req.headers.get("x-vercel-ip-city") || "";
  try { city = decodeURIComponent(city); } catch {}
  const filas = lista
    .filter((e: any) => TIPOS.has(String(e?.type)))
    .map((e: any) => ({
      tenant_id: tenant, visit_id: visit, campaign, campaign_id: campaignId, medium,
      type: String(e.type),
      label: typeof e.label === "string" ? e.label.replace(/\s+/g, " ").trim().slice(0, 50) || null : null,
      value: Number.isFinite(Number(e.value)) ? Math.max(0, Math.min(7200, Math.round(Number(e.value)))) : null,
      device: ua.device, os: ua.os, browser: ua.browser, city: city.slice(0, 60) || null,
    }));
  if (!filas.length) return NextResponse.json({ ok: false });
  const { error } = await createAdminSupabase().from("booking_events").insert(filas);
  return NextResponse.json({ ok: !error });
}
