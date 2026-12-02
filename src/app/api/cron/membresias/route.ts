import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { cargarCredencialAbono } from "@/lib/deposit";
import { baseUrl, sincronizarSocio } from "@/lib/membresias-mp";
import { contexto } from "@/lib/membresias-socio";
import { cupos, tocaCorreo } from "@/lib/membresias-reglas";
import { sendMembershipBookingReminder } from "@/lib/resend";

// Revisión diaria: pregunta a Mercado Pago por los socios pendientes, activos o atrasados
// (cobros mensuales, rechazos, cancelaciones, prepagos vencidos). Exige CRON_SECRET.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const sb = createAdminSupabase();
  const hace = new Date(Date.now() - 20 * 3600_000).toISOString();
  const { data: socios, error } = await sb.from("membership_members").select("*").in("status", ["pending", "active", "past_due"])
    .or(`last_checked_at.is.null,last_checked_at.lt.${hace}`).limit(300);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const tokens = new Map<string, string | null>();
  let revisados = 0;
  for (const s of socios || []) {
    // Pendientes de más de 3 días sin pago: se cierran para no ensuciar la lista.
    if (s.status === "pending" && Date.now() - new Date(s.created_at).getTime() > 3 * 86400_000) {
      await sb.from("membership_members").update({ status: "cancelled", last_checked_at: new Date().toISOString() }).eq("id", s.id);
      continue;
    }
    if (!tokens.has(s.tenant_id)) tokens.set(s.tenant_id, (await cargarCredencialAbono(sb, s.tenant_id)).token);
    const token = tokens.get(s.tenant_id);
    if (!token) continue;
    try { await sincronizarSocio(sb, token, s); revisados++; } catch (e: any) { console.error("[cron/membresias]", s.id, e?.message || e); }
  }

  // Correo para agendar la siguiente hora: N días después de la última visita, si no tiene hora futura y le quedan sesiones.
  let correos = 0;
  const { data: activos } = await sb.from("membership_members").select("*").eq("status", "active").limit(1000);
  const negocios = new Map<string, any>();
  for (const s of activos || []) {
    try {
      const { ctx } = await contexto(sb, s);
      const meses = s.price_kind === "prepago" ? s.months : 1;
      const visita = tocaCorreo(ctx, s.reminder_for_visit, meses);
      if (!visita) continue;
      if (!negocios.has(s.tenant_id)) negocios.set(s.tenant_id, (await sb.from("tenants").select("name, slug, logo_url").eq("id", s.tenant_id).single()).data);
      const t = negocios.get(s.tenant_id);
      if (!t?.slug) continue;
      const quedan = cupos(ctx, meses).reduce((x, c) => x + c.quedan, 0);
      const r = await sendMembershipBookingReminder({ to: s.client_email, name: String(s.client_name).split(" ")[0], businessName: t.name, businessLogoUrl: t.logo_url, planName: s.plan_snapshot?.name || "", quedan, link: `${baseUrl()}/membresias/agendar?tenant=${t.slug}&e=${encodeURIComponent(s.client_email)}` });
      if (r.success) { await sb.from("membership_members").update({ reminder_for_visit: visita }).eq("id", s.id); correos++; }
    } catch (e: any) { console.error("[cron/membresias] correo", s.id, e?.message || e); }
  }
  return NextResponse.json({ ok: true, revisados, correos });
}
