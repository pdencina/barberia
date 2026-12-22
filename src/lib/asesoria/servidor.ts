import { NextResponse } from "next/server";
import { createAdminSupabase, createServerSupabase, getCallerForView } from "@/lib/supabase/server";
import { notify } from "@/lib/notify";
import { sendPush } from "@/lib/push";
import { EN_LINEA_MS, MAX_ARCHIVO, TIPOS_ARCHIVO, extension, horasLibres, type TipoAsesor } from "@/lib/asesoria/logica";

// Asesoría: accesos, mensajes y avisos. Los consultores son EXTERNOS: solo ven lo que el negocio escribe o adjunta aquí,
// nunca ventas, clientes ni nada del negocio. Al negocio solo se le muestra el nombre visible del consultor.
export type Admin = ReturnType<typeof createAdminSupabase>;
const json = (error: string, status: number) => NextResponse.json({ error }, { status });
export const mal = (error: string, status = 400) => json(error, status);
export const faltaTabla = (e: any) => !!e && (e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202");
export const errorBase = (e: any, donde: string) => {
  if (faltaTabla(e)) return json("Falta aplicar la migración 224.", 503);
  console.error(`[asesoria] ${donde}:`, e?.code, e?.message);
  return json("No se pudo completar. Intenta de nuevo.", 500);
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/* ---------- Accesos ---------- */
export async function asesoriaActiva(db: Admin, tenantId: string): Promise<boolean> {
  const { data } = await db.from("advisory_settings").select("enabled, pilot_tenant_ids").maybeSingle();   // sin la migración: apagada
  return !!data && (data.enabled || (data.pilot_tenant_ids || []).includes(tenantId));
}

type Fallo = { ok: false; response: NextResponse };
/** Lado del negocio: solo su administrador (temas tributarios y legales no son para recepción ni profesionales). */
export async function exigirNegocio(): Promise<Fallo | { ok: true; db: Admin; userId: string; tenantId: string }> {
  const c = await getCallerForView();
  if (!c.userId) return { ok: false, response: json("No autenticado", 401) };
  if ((c.role !== "admin" && c.role !== "super_admin") || !c.tenantId) return { ok: false, response: json("No autorizado", 403) };
  const db = createAdminSupabase();
  if (!(await asesoriaActiva(db, c.tenantId))) return { ok: false, response: json("La asesoría no está disponible por ahora.", 403) };
  return { ok: true, db, userId: c.userId, tenantId: c.tenantId };
}

export interface Asesor { user_id: string; kind: TipoAsesor; display_name: string; active: boolean; available: boolean; meeting_link: string | null }
export async function cargarAsesor(): Promise<{ sesion: boolean; asesor: Asesor | null }> {
  const { data: { user } } = await createServerSupabase().auth.getUser();
  if (!user) return { sesion: false, asesor: null };
  const { data } = await createAdminSupabase().from("advisors").select("user_id, kind, display_name, active, available, meeting_link").eq("user_id", user.id).maybeSingle();
  return { sesion: true, asesor: (data as Asesor) || null };
}
export async function exigirAsesor(): Promise<Fallo | { ok: true; db: Admin; asesor: Asesor }> {
  const { sesion, asesor } = await cargarAsesor();
  if (!sesion) return { ok: false, response: json("No autenticado", 401) };
  if (!asesor?.active) return { ok: false, response: json("No autorizado", 403) };
  return { ok: true, db: createAdminSupabase(), asesor };
}

export async function hayAlguienEnLinea(db: Admin): Promise<boolean> {
  const { count } = await db.from("advisors").select("user_id", { count: "exact", head: true })
    .eq("active", true).eq("available", true).gte("last_seen_at", new Date(Date.now() - EN_LINEA_MS).toISOString());
  return (count || 0) > 0;
}

/* ---------- Horas ---------- */
/** Horas libres de cada consultor activo: { asesorId: [iso, ...] }. */
export async function horasPorAsesor(db: Admin): Promise<Map<string, string[]>> {
  const ahora = Date.now();
  const { data: asesores, error } = await db.from("advisors").select("user_id").eq("active", true);
  if (error) throw error;
  const ids = (asesores || []).map((a: any) => a.user_id as string);
  if (!ids.length) return new Map();
  const [h, d, m] = await Promise.all([
    db.from("advisor_hours").select("advisor_id, weekday, start_time, end_time").in("advisor_id", ids),
    db.from("advisor_days_off").select("advisor_id, day").in("advisor_id", ids).gte("day", new Date(ahora - 86_400_000).toISOString().slice(0, 10)),
    db.from("advisory_meetings").select("advisor_id, starts_at").in("advisor_id", ids).neq("status", "cancelada").gte("starts_at", new Date(ahora).toISOString()),
  ]);
  for (const r of [h, d, m]) if (r.error) throw r.error;
  return new Map(ids.map((id) => [id, horasLibres({
    tramos: (h.data as any[]).filter((x) => x.advisor_id === id),
    diasLibres: (d.data as any[]).filter((x) => x.advisor_id === id).map((x) => x.day),
    ocupadas: (m.data as any[]).filter((x) => x.advisor_id === id).map((x) => x.starts_at),
  }, ahora)]));
}

/* ---------- Mensajes ---------- */
export async function mensajesDe(db: Admin, casoId: string, desde: number) {
  let q = db.from("advisory_messages").select("id, sender, sender_name, body, file_name, created_at").eq("case_id", casoId);
  // Primera carga: los últimos 300. Después, solo lo nuevo.
  q = desde > 0 ? q.gt("id", desde).order("id").limit(300) : q.order("id", { ascending: false }).limit(300);
  const { data, error } = await q;
  if (error) throw error;
  return desde > 0 ? data! : data!.reverse();
}

/** Lee texto y archivo de un envío (JSON o formulario). */
export async function leerMensaje(req: Request): Promise<{ ok: true; texto: string; archivo: File | null } | { ok: false; error: string }> {
  let texto = "", archivo: File | null = null;
  try {
    if ((req.headers.get("content-type") || "").includes("multipart/form-data")) {
      const f = await req.formData();
      texto = String(f.get("body") || "");
      const a = f.get("file");
      if (a && typeof a !== "string" && a.size > 0) archivo = a;
    } else texto = String((await req.json())?.body || "");
  } catch { return { ok: false, error: "No se pudo leer el mensaje." }; }
  texto = texto.trim().slice(0, 4000);
  if (!texto && !archivo) return { ok: false, error: "Escribe un mensaje." };
  if (archivo && archivo.size > MAX_ARCHIVO) return { ok: false, error: "El archivo pesa demasiado (máximo 4 MB)." };
  if (archivo && !TIPOS_ARCHIVO[extension(archivo.name)]) return { ok: false, error: "Ese tipo de archivo no se puede enviar. Usa PDF, foto, Excel o Word." };
  return { ok: true, texto, archivo };
}

export async function guardarMensaje(db: Admin, m: { casoId: string; de: "negocio" | "asesor" | "sistema"; userId: string | null; nombre: string; texto: string; archivo?: File | null }) {
  let ruta: string | null = null, nombre: string | null = null;
  if (m.archivo) {
    const ext = extension(m.archivo.name);
    nombre = m.archivo.name.replace(/[\u0000-\u001f"\\/]/g, "").slice(-120);
    ruta = `${m.casoId}/${crypto.randomUUID()}.${ext}`;
    const up = await db.storage.from("advisory-files").upload(ruta, new Uint8Array(await m.archivo.arrayBuffer()), { contentType: TIPOS_ARCHIVO[ext] });
    if (up.error) throw up.error;
  }
  const { data, error } = await db.rpc("advisory_add_message", {
    p_case: m.casoId, p_sender: m.de, p_sender_id: m.userId, p_sender_name: m.nombre, p_body: m.texto, p_file_path: ruta, p_file_name: nombre,
  });
  if (error) {
    if (ruta) await db.storage.from("advisory-files").remove([ruta]);
    throw error;
  }
  return { sinLeerAntes: Number((data as any[])?.[0]?.unread_before) || 0 };
}

/** Enlace de descarga de un adjunto. `tenantId` null = consultor (ve todas las consultas). */
export async function abrirArchivo(db: Admin, id: string, tenantId: string | null) {
  if (!/^\d{1,15}$/.test(id)) return mal("No encontrado", 404);
  const { data } = await db.from("advisory_messages").select("file_path, file_name, case:advisory_cases!inner(tenant_id)").eq("id", id).maybeSingle();
  const m = data as any;
  if (!m?.file_path || (tenantId && m.case?.tenant_id !== tenantId)) return mal("No encontrado", 404);
  const { data: s } = await db.storage.from("advisory-files").createSignedUrl(m.file_path, 60, { download: m.file_name || true });
  return s?.signedUrl ? NextResponse.redirect(s.signedUrl) : mal("No encontrado", 404);
}

/* ---------- Avisos (nunca lanzan errores) ---------- */
const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
async function correo(para: string[], titulo: string, texto: string, url: string) {
  if (!process.env.RESEND_API_KEY || !para.length) return;
  const { getResendClient } = await import("@/lib/resend-client");
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://www.re-booking.cl";
  const resend = getResendClient();
  // Uno por persona: así nadie ve el correo de los demás.
  for (const to of para) {
    await resend.emails.send({
      from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>", to, subject: titulo,
      html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:24px;background:#F4F6F8;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">
<div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #E5E7EB;border-radius:16px;padding:28px;">
<img src="https://www.re-booking.cl/logo-horizontal.png" alt="re-booking" height="30" style="height:30px;width:auto;border:0;margin-bottom:18px;" />
<h2 style="margin:0 0 8px;font-size:18px;color:#111827;">${esc(titulo)}</h2>
<p style="margin:0 0 20px;font-size:15px;color:#374151;line-height:1.5;">${esc(texto)}</p>
<a href="${base}${url}" style="display:inline-block;background:#0F8B8D;color:#fff;text-decoration:none;padding:11px 24px;border-radius:10px;font-weight:700;font-size:14px;">Abrir en re-booking</a>
</div></body></html>`,
    });
  }
}
const correosDe = async (db: Admin, ids: string[]) =>
  ids.length ? (((await db.from("profiles").select("email").in("id", ids)).data as any[]) || []).map((p) => p.email).filter(Boolean) : [];

/** Avisa al consultor asignado, o a todos los activos si la consulta aún no tiene uno. */
export async function avisarAsesores(db: Admin, a: { asesorId?: string | null; titulo: string; texto: string; url: string; correo?: boolean }) {
  try {
    let q = db.from("advisors").select("user_id").eq("active", true);
    if (a.asesorId) q = q.eq("user_id", a.asesorId);
    const ids = (((await q).data as any[]) || []).map((x) => x.user_id);
    await sendPush({ userIds: ids, title: a.titulo, body: a.texto, url: a.url });
    if (a.correo) await correo(await correosDe(db, ids), a.titulo, a.texto, a.url);
  } catch (e) { console.error("[asesoria] aviso a consultores:", e); }
}
export async function avisarNegocio(db: Admin, a: { tenantId: string; userId: string | null; titulo: string; texto: string; url: string; correo?: boolean }) {
  try {
    await notify({ tenantId: a.tenantId, kind: "advisory", roles: ["admin"], title: a.titulo, body: a.texto, url: a.url });
    if (a.correo && a.userId) await correo(await correosDe(db, [a.userId]), a.titulo, a.texto, a.url);
  } catch (e) { console.error("[asesoria] aviso al negocio:", e); }
}

/** Recordatorio de reuniones de la próxima hora. Lo llama el cron de cada hora; tolera que falte la migración. */
export async function recordarReuniones(db: Admin) {
  const ahora = Date.now();
  const { data, error } = await db.from("advisory_meetings").select("id, tenant_id, advisor_id, starts_at, case_id, case:advisory_cases(created_by)")
    .eq("status", "agendada").is("reminded_at", null).gt("starts_at", new Date(ahora).toISOString()).lte("starts_at", new Date(ahora + 75 * 60_000).toISOString());
  if (error || !data) return;
  for (const m of data as any[]) {
    const { data: mia } = await db.from("advisory_meetings").update({ reminded_at: new Date().toISOString() }).eq("id", m.id).is("reminded_at", null).select("id");
    if (!mia?.length) continue;
    const hora = new Date(m.starts_at).toLocaleTimeString("es-CL", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    await avisarNegocio(db, { tenantId: m.tenant_id, userId: m.case?.created_by, titulo: `Tu asesoría es hoy a las ${hora}`, texto: "Dura 20 minutos. Entra unos minutos antes para ver cómo conectarte.", url: `/dashboard/asesoria?consulta=${m.case_id}`, correo: true });
    await avisarAsesores(db, { asesorId: m.advisor_id, titulo: `Reunión a las ${hora}`, texto: "Revisa la ficha del negocio antes de empezar.", url: "/asesor/agenda" });
  }
}
