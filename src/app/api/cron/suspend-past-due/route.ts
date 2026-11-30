import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { pasoDeCorte } from "@/lib/corte-cancelados";

export const dynamic = "force-dynamic";

// Vercel Cron:
//  1. Suscripciones «past_due» (renovación fallida) con la gracia vencida => se suspende el negocio. Mercado Pago reintenta en esos
//     2 días; si aprueba, el webhook limpia el estado antes de que esto actúe.
//  2. Suscripciones canceladas por el negocio: al terminar lo pagado se suspende, avisando antes por correo (lib/corte-cancelados).
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = createAdminSupabase();

  const { data: overdue } = await supabase.from("subscriptions").select("id, tenant_id")
    .eq("status", "past_due").lt("grace_until", new Date().toISOString());
  const aSuspender: string[] = (overdue || []).map((s: any) => s.tenant_id).filter(Boolean);
  const cancelados = await cortarCancelados(supabase);
  const tenantIds = Array.from(new Set([...aSuspender, ...cancelados.suspender]));
  if (!tenantIds.length) return NextResponse.json({ suspended: 0, avisados: cancelados.avisados });

  // Suspende el negocio (bloquea acceso) sin tocar Mercado Pago: al pagar, el webhook reactiva todo.
  await supabase.from("tenants").update({ status: "suspended" }).in("id", tenantIds);

  try {
    const { notifyPlatform, tenantLabel } = await import("@/lib/platform-alerts");
    const names: string[] = [];
    for (const id of tenantIds.slice(0, 5)) names.push(await tenantLabel(supabase, id));
    await notifyPlatform({
      kind: "tenant_suspended",
      title: tenantIds.length === 1 ? "Se suspendió un negocio" : `Se suspendieron ${tenantIds.length} negocios`,
      body: names.join(", ") + (tenantIds.length > 5 ? " y otros" : "") + " (cobro fallido o suscripción cancelada y vencida).",
      url: "/dashboard/superadmin/tenants",
    });
  } catch {}

  return NextResponse.json({ suspended: tenantIds.length, avisados: cancelados.avisados });
}

async function cortarCancelados(supabase: any): Promise<{ suspender: string[]; avisados: number }> {
  const suspender: string[] = [];
  let avisados = 0;
  const { data: subs } = await supabase.from("subscriptions")
    .select("id, tenant_id, current_period_end, grace_until, created_at, tenant:tenants(name, status, plan, admin_email)")
    .eq("status", "cancelled");
  for (const s of (subs as any[]) || []) {
    const t = s.tenant;
    // Lite es pago único sin vencimiento y Enterprise se maneja a mano: nunca se cortan solos.
    if (!t || t.status === "suspended" || t.plan === "lite" || t.plan === "enterprise") continue;
    const p = pasoDeCorte(s);
    if (p.paso === "nada") continue;
    // Si después se abrió otra suscripción para el negocio, esta ya no manda.
    const { data: ultima } = await supabase.from("subscriptions").select("id").eq("tenant_id", s.tenant_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (ultima?.id !== s.id) continue;
    if (p.paso === "suspender") { suspender.push(s.tenant_id); continue; }
    if (!t.admin_email) continue; // sin correo no hay aviso posible: no se corta
    try {
      const { getResendClient } = await import("@/lib/resend-client");
      const fecha = p.corte.toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Santiago" });
      const base = process.env.NEXT_PUBLIC_APP_URL || "https://www.re-booking.cl";
      const nombre = String(t.name || "tu negocio").replace(/&/g, "&amp;").replace(/</g, "&lt;");
      const { error } = await getResendClient().emails.send({
        from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
        to: t.admin_email,
        subject: `Tu acceso a re-booking termina el ${fecha}`,
        html: `<div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto;padding:30px;background:#F5F7FA">
<div style="background:#fff;border:1px solid #e5e7eb;border-radius:16px;padding:32px">
<img src="https://www.re-booking.cl/logo-horizontal.png" alt="re-booking" height="30" style="height:30px;width:auto;margin-bottom:18px" />
<h1 style="color:#1F2937;font-size:20px;margin:0 0 12px">Tu acceso termina el ${fecha}</h1>
<p style="color:#6B7280;font-size:14px;line-height:1.6">Cancelaste la suscripción de <strong>${nombre}</strong>. Desde esa fecha el panel quedará bloqueado. Tus datos se conservan: si activas un plan, todo vuelve a funcionar.</p>
<div style="text-align:center;margin-top:24px"><a href="${base}/dashboard/configuracion/facturacion" style="display:inline-block;background:#0F8B8D;color:#fff;text-decoration:none;padding:12px 32px;border-radius:8px;font-weight:bold;font-size:14px">Seguir con re-booking</a></div>
</div></div>`,
      });
      if (error) throw new Error(error.message);
      await supabase.from("subscriptions").update({ grace_until: p.corte.toISOString() }).eq("id", s.id);
      avisados++;
    } catch (e: any) {
      console.error("[suspend-past-due] aviso de corte no enviado:", e?.message || e); // se reintenta en la próxima vuelta
    }
  }
  return { suspender, avisados };
}
