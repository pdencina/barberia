import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { cargarCredencialAbono } from "@/lib/deposit";
import { firmaOk, sincronizarSocio } from "@/lib/membresias-mp";

// Aviso de Mercado Pago (prepago). La dirección lleva el negocio firmado (?t=&s=). No se confía en el cuerpo:
// se consulta el pago con el token del negocio y se sincroniza el socio de su external_reference.
export async function POST(req: NextRequest) {
  const url = new URL(req.url);
  const t = url.searchParams.get("t");
  if (!firmaOk(t, url.searchParams.get("s"))) return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
  const body = await req.json().catch(() => ({} as any));
  const id = url.searchParams.get("data.id") || body?.data?.id?.toString() || url.searchParams.get("id");
  const sb = createAdminSupabase();
  const cred = await cargarCredencialAbono(sb, t!);
  if (!cred.token || !id) return NextResponse.json({ received: true });
  try {
    const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${cred.token}` }, cache: "no-store" });
    const p = await r.json().catch(() => ({}));
    const ref = p?.external_reference;
    if (!ref) return NextResponse.json({ received: true });
    const { data: s } = await sb.from("membership_members").select("*").eq("id", ref).eq("tenant_id", t).maybeSingle();
    if (s) await sincronizarSocio(sb, cred.token, s);
  } catch (e: any) {
    console.error("[webhooks/membresias]", e?.message || e);
    return NextResponse.json({ error: "No se pudo procesar" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
