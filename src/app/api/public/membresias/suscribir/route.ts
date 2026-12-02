import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { cargarCredencialAbono } from "@/lib/deposit";
import { negocioPorSlug, planesPublicos } from "@/lib/membresias-publico";
import { crearCobro, nuevoCodigo, type Socio } from "@/lib/membresias-mp";

const correoOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

// POST pública: el cliente elige plan y forma de pago; se crea el socio «pendiente» y se devuelve el link de Mercado Pago.
// El precio sale de la base (nunca del navegador).
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const sb = createAdminSupabase();
  const t = await negocioPorSlug(sb, b.slug);
  if (!t || !t.memberships_enabled) return NextResponse.json({ error: "Este negocio no tiene membresías disponibles" }, { status: 404 });

  const nombre = String(b.nombre || "").trim().slice(0, 80);
  const email = String(b.email || "").trim().toLowerCase().slice(0, 120);
  const telefono = String(b.telefono || "").replace(/[^\d+]/g, "").slice(0, 20);
  if (nombre.length < 2) return NextResponse.json({ error: "Escribe tu nombre" }, { status: 400 });
  if (!correoOk(email)) return NextResponse.json({ error: "Revisa tu correo" }, { status: 400 });
  if (!b.acepta) return NextResponse.json({ error: "Debes aceptar los términos y condiciones" }, { status: 400 });

  const { planes } = await planesPublicos(sb, t.id);
  const plan: any = planes.find((p: any) => p.id === b.planId);
  if (!plan) return NextResponse.json({ error: "Esa membresía ya no está disponible" }, { status: 404 });
  if (plan.agotado) return NextResponse.json({ error: "No quedan cupos en esta membresía" }, { status: 409 });
  const precio = plan.precios.find((x: any) => x.kind === (b.kind === "prepago" ? "prepago" : "mensual"));
  if (!precio) return NextResponse.json({ error: "Esa forma de pago no está disponible" }, { status: 400 });

  // Freno simple: no más de 3 intentos pendientes del mismo correo en la última hora.
  const haceUnaHora = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await sb.from("membership_members").select("id", { count: "exact", head: true }).eq("tenant_id", t.id).eq("client_email", email).eq("status", "pending").gte("created_at", haceUnaHora);
  if ((count || 0) >= 3) return NextResponse.json({ error: "Ya tienes un pago en curso. Revisa tu correo o intenta en un rato." }, { status: 429 });

  const cred = await cargarCredencialAbono(sb, t.id);
  if (!cred.token) return NextResponse.json({ error: "El negocio aún no conectó su Mercado Pago" }, { status: 503 });

  const snapshot = { name: plan.name, credits_per_month: plan.credits_per_month, servicios: plan.servicios, settings: plan.settings, precio };
  let socio: any = null;
  for (let i = 0; i < 5 && !socio; i++) {
    const r = await sb.from("membership_members").insert({
      tenant_id: t.id, plan_id: plan.id, client_name: nombre, client_email: email, client_phone: telefono || null, member_code: nuevoCodigo(),
      price_kind: precio.kind, months: precio.months, price: precio.price, plan_snapshot: snapshot, terms_accepted_at: new Date().toISOString(),
    }).select("*").single();
    if (r.error && r.error.code !== "23505") return NextResponse.json({ error: r.error.message }, { status: 500 });
    socio = r.data;
  }
  if (!socio) return NextResponse.json({ error: "Intenta de nuevo" }, { status: 500 });

  const cobro = await crearCobro(cred.token, socio as Socio, plan.name, t.name);
  if ("error" in cobro) {
    await sb.from("membership_members").delete().eq("id", socio.id);
    return NextResponse.json({ error: cobro.error }, { status: 502 });
  }
  if (cobro.preapprovalId) await sb.from("membership_members").update({ mp_preapproval_id: cobro.preapprovalId }).eq("id", socio.id);
  return NextResponse.json({ url: cobro.url });
}
