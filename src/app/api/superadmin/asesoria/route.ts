import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, requireRole } from "@/lib/supabase/server";
import { errorBase, esUuid, mal } from "@/lib/asesoria/servidor";
import { EN_LINEA_MS, TIPOS_ASESOR } from "@/lib/asesoria/logica";

export const dynamic = "force-dynamic";

// Super admin: enciende la asesoría, crea los accesos de los consultores y ve los resultados (solo números, sin leer los chats).
export async function GET() {
  const g = await requireRole(["super_admin"]);
  if (!g.ok) return g.response;
  const db = createAdminSupabase();
  const [s, a, c, m, l, t] = await Promise.all([
    db.from("advisory_settings").select("enabled, pilot_tenant_ids").maybeSingle(),
    db.from("advisors").select("user_id, kind, display_name, active, available, last_seen_at, perfil:profiles!user_id(email)").order("created_at"),
    db.from("advisory_cases").select("id, tenant_id, advisor_id, created_at, first_reply_at").order("created_at", { ascending: false }).limit(1000),
    db.from("advisory_meetings").select("advisor_id, status").order("created_at", { ascending: false }).limit(1000),
    db.from("advisory_leads").select("tenant_id, stage"),
    db.from("tenants").select("id, name").order("name"),
  ]);
  const error = s.error || a.error || c.error || m.error || l.error || t.error;
  if (error) return errorBase(error, "superadmin");
  const casos = c.data as any[], citas = m.data as any[], leads = l.data as any[];
  const min = casos.filter((x) => x.first_reply_at).map((x) => (Date.parse(x.first_reply_at) - Date.parse(x.created_at)) / 60_000).sort((x, y) => x - y);
  const de = (id: string) => ({ consultas: casos.filter((x) => x.advisor_id === id).length, realizadas: citas.filter((x) => x.advisor_id === id && x.status === "realizada").length });
  return NextResponse.json({
    activa: !!s.data?.enabled, prueba: s.data?.pilot_tenant_ids || [], negocios: t.data,
    asesores: (a.data as any[]).map((x) => ({
      id: x.user_id, nombre: x.display_name, tipo: x.kind, correo: x.perfil?.email || "", activo: x.active,
      enLinea: x.active && x.available && !!x.last_seen_at && Date.now() - Date.parse(x.last_seen_at) < EN_LINEA_MS, ...de(x.user_id),
    })),
    resultados: {
      negocios: new Set(casos.map((x) => x.tenant_id)).size, consultas: casos.length,
      agendadas: citas.filter((x) => x.status !== "cancelada").length, realizadas: citas.filter((x) => x.status === "realizada").length,
      noAsistio: citas.filter((x) => x.status === "no_asistio").length, clientes: leads.filter((x) => x.stage === "cliente").length,
      respuestaMin: min.length ? Math.round(min[Math.floor(min.length / 2)]) : null,
    },
  });
}

// Crea el acceso. No se define ni se muestra una clave: la persona entra con el código que llega a su correo.
export async function POST(req: NextRequest) {
  const g = await requireRole(["super_admin"]);
  if (!g.ok) return g.response;
  const b = await req.json().catch(() => null);
  const nombre = typeof b?.nombre === "string" ? b.nombre.trim().slice(0, 60) : "";
  const email = typeof b?.correo === "string" ? b.correo.trim().toLowerCase() : "";
  if (nombre.length < 2) return mal("Escribe el nombre.");
  if (email.length > 200 || !/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(email)) return mal("Escribe un correo válido.");
  if (!Object.prototype.hasOwnProperty.call(TIPOS_ASESOR, b?.tipo)) return mal("Elige si es contador o agente.");

  const db = createAdminSupabase();
  const { error: eTabla } = await db.from("advisors").select("user_id").limit(1);
  if (eTabla) return errorBase(eTabla, "crear consultor");
  const { data, error } = await db.auth.admin.createUser({ email, password: randomBytes(24).toString("base64url"), email_confirm: true, user_metadata: { name: nombre, role: "client" } });
  if (error || !data.user) {
    if (/already|exists|registered/i.test(error?.message || "")) return mal("Ese correo ya tiene una cuenta en re-booking. Usa otro correo para el consultor.", 409);
    return errorBase(error, "crear cuenta");
  }
  const id = data.user.id;
  // Perfil sin negocio y con el rol de menos permisos: lo que lo hace consultor es la fila en advisors.
  const p = await db.from("profiles").upsert({ id, name: nombre, email, role: "client", tenant_id: null });
  const r = p.error ? p : await db.from("advisors").insert({ user_id: id, kind: b.tipo, display_name: nombre });
  if (r.error) {
    await db.from("profiles").delete().eq("id", id);
    await db.auth.admin.deleteUser(id);
    return errorBase(r.error, "crear perfil");
  }

  let avisado = false;
  if (process.env.RESEND_API_KEY) {
    try {
      const { getResendClient } = await import("@/lib/resend-client");
      const base = process.env.NEXT_PUBLIC_APP_URL || "https://www.re-booking.cl";
      const env = await getResendClient().emails.send({
        from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>", to: email, subject: "Tu acceso al portal de asesoría de re-booking",
        html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:24px;background:#F4F6F8;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;"><div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #E5E7EB;border-radius:16px;padding:28px;color:#374151;font-size:15px;line-height:1.6;">
<img src="https://www.re-booking.cl/logo-horizontal.png" alt="re-booking" height="30" style="height:30px;width:auto;border:0;margin-bottom:18px;" />
<h2 style="margin:0 0 8px;font-size:18px;color:#111827;">Tu portal de asesoría está listo</h2>
<p>1. Abre la página de ingreso.<br>2. Toca «Entrar con un código al correo».<br>3. Escribe este mismo correo y el código que te llegará.<br>4. Parte por «Mi horario», para que los negocios puedan reservar contigo.</p>
<a href="${base}/login" style="display:inline-block;background:#0F8B8D;color:#fff;text-decoration:none;padding:11px 24px;border-radius:10px;font-weight:700;font-size:14px;">Entrar</a></div></body></html>`,
      });
      avisado = !env.error;
    } catch (e) { console.error("[asesoria] correo de acceso:", e); }
  }
  return NextResponse.json({ id, avisado }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const g = await requireRole(["super_admin"]);
  if (!g.ok) return g.response;
  const b = await req.json().catch(() => null);
  const db = createAdminSupabase();
  if (esUuid(b?.id) && typeof b.activo === "boolean") {
    const { error } = await db.from("advisors").update({ active: b.activo }).eq("user_id", b.id);
    return error ? errorBase(error, "activar consultor") : NextResponse.json({ ok: true });
  }
  const cambio: Record<string, unknown> = {};
  if (typeof b?.activa === "boolean") cambio.enabled = b.activa;
  if (Array.isArray(b?.prueba) && b.prueba.length <= 50 && b.prueba.every(esUuid)) cambio.pilot_tenant_ids = b.prueba;
  if (!Object.keys(cambio).length) return mal("Datos incompletos");
  const { error } = await db.from("advisory_settings").update({ ...cambio, updated_at: new Date().toISOString() }).eq("id", true);
  return error ? errorBase(error, "configurar") : NextResponse.json({ ok: true });
}
