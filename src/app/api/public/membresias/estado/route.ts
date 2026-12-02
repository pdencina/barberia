import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { cargarCredencialAbono } from "@/lib/deposit";
import { firmaOk, sincronizarSocio } from "@/lib/membresias-mp";

// GET pública: el cliente vuelve de Mercado Pago (?m=<socio>&s=<firma>). Se consulta el pago y se muestra su código.
export async function GET(req: NextRequest) {
  const q = new URL(req.url).searchParams;
  const m = q.get("m");
  if (!firmaOk(m, q.get("s"))) return NextResponse.json({ error: "Enlace no válido" }, { status: 403 });
  const sb = createAdminSupabase();
  const { data: s } = await sb.from("membership_members").select("*").eq("id", m).maybeSingle();
  if (!s) return NextResponse.json({ error: "No encontramos tu membresía" }, { status: 404 });
  let estado = s.status;
  const cred = await cargarCredencialAbono(sb, s.tenant_id);
  if (cred.token && ["pending", "active", "past_due"].includes(s.status)) estado = await sincronizarSocio(sb, cred.token, s);
  const { data: t } = await sb.from("tenants").select("name, slug, logo_url").eq("id", s.tenant_id).single();
  const activo = estado === "active";
  return NextResponse.json({
    estado, negocio: t, plan: s.plan_snapshot?.name, nombre: s.client_name, email: activo ? s.client_email : null, kind: s.price_kind,
    codigo: activo ? s.member_code : null,
    ajustes: activo ? s.plan_snapshot?.settings?.siguientes || null : null,
  });
}
