import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, authorizeBarberManagement, getCurrentUserRoleAndTenant, resolveTenantForRequest } from "@/lib/supabase/server";
import { todayInChile } from "@/lib/utils";
import { diasExtra } from "@/lib/dias-extra";
import { isOnVacation } from "@/lib/vacations";
import { arriendoPuedeEditarHoy, MENSAJE_HORARIO_BLOQUEADO } from "@/lib/horario-arriendo";

export const dynamic = "force-dynamic";

// Oti: abrir (o quitar) un dia de atencion extra. Administracion y recepcion, para los profesionales de su negocio; un profesional, solo el suyo
// y con las mismas reglas que su horario (arriendo, domingos y lunes). El negocio sale de la sesion y del profesional, nunca del navegador.
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const FALTA = "Falta aplicar la migración 195 (días extra).";
const fechaOk = (f: unknown): f is string => typeof f === "string" && FECHA.test(f) && !Number.isNaN(Date.parse(f)) && new Date(`${f}T12:00:00Z`).toISOString().startsWith(f) && f >= todayInChile();

async function motivoSinPermiso(barberId: string): Promise<string | null> {
  const a = await authorizeBarberManagement(barberId, { allowSelf: true });
  if (!a.ok) return "No tienes permiso para cambiar el horario de ese profesional.";
  if (a.self && a.role === "barber") {
    const { data } = await createAdminSupabase().from("profiles").select("work_mode").eq("id", barberId).single();
    if (data?.work_mode !== "rental") return "Tu horario lo cambia el administrador o recepción.";
    if (!arriendoPuedeEditarHoy()) return MENSAJE_HORARIO_BLOQUEADO;
  }
  return null;
}

export async function GET(req: NextRequest) {
  const { userId, role } = await getCurrentUserRoleAndTenant();
  if (!userId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const date = new URL(req.url).searchParams.get("date");
  if (!fechaOk(date)) return NextResponse.json({ error: "Elige una fecha de hoy en adelante." }, { status: 400 });
  const { tenantId } = await resolveTenantForRequest(null);
  if (!tenantId || tenantId === "ALL") return NextResponse.json({ error: "Elige un negocio primero." }, { status: 400 });

  const sb = createAdminSupabase();
  let q = sb.from("profiles").select("id, name, role, also_attends_clients").eq("tenant_id", tenantId).eq("active", true).order("name");
  if (role === "barber") q = q.eq("id", userId);
  const { data: perfiles } = await q;
  const equipo = ((perfiles as any[]) || []).filter((p) => p.role === "barber" || p.also_attends_clients);
  const ids = equipo.map((p) => p.id);
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  const [{ data: horarios }, { data: bloqueos }, extras, { error: sinTabla }] = await Promise.all([
    ids.length ? sb.from("barber_schedule").select("barber_id, day_of_week, is_working, start_time, end_time").in("barber_id", ids) : Promise.resolve({ data: [] as any[] }),
    ids.length ? sb.from("barber_blocks").select("barber_id").in("barber_id", ids).eq("date", date).eq("all_day", true) : Promise.resolve({ data: [] as any[] }),
    diasExtra(sb, ids, date, date),
    sb.from("barber_extra_days").select("id").limit(1),
  ]);
  const profesionales = await Promise.all(equipo.map(async (p) => {
    const suyos = ((horarios as any[]) || []).filter((h) => h.barber_id === p.id);
    const dia = suyos.find((h) => h.day_of_week === dow);
    const x = extras.find((e) => e.barber_id === p.id) || null;
    // Horas sugeridas: las que mas repite en su semana.
    const veces = new Map<string, number>();
    for (const h of suyos) if (h.is_working) { const k = `${String(h.start_time).slice(0, 5)}|${String(h.end_time).slice(0, 5)}`; veces.set(k, (veces.get(k) || 0) + 1); }
    const [desde, hasta] = (Array.from(veces.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "10:00|18:00").split("|");
    return {
      id: p.id as string, name: p.name as string,
      habitual: dia?.is_working ? `${String(dia.start_time).slice(0, 5)} a ${String(dia.end_time).slice(0, 5)}` : null,
      extra: x ? { desde: x.start_time, hasta: x.end_time } : null,
      sugerido: { desde, hasta },
      bloqueado: ((bloqueos as any[]) || []).some((b) => b.barber_id === p.id) ? "tiene el día bloqueado" : (await isOnVacation(sb, p.id, date)) ? "está de vacaciones" : null,
    };
  }));
  return NextResponse.json({ profesionales, migracionPendiente: !!sinTabla });
}

// { date, barberIds, desde, hasta } abre el dia. { date, barberIds, accion: "quitar" } lo quita. { date, accion: "restaurar", previo } deshace.
export async function POST(req: NextRequest) {
  const { userId } = await getCurrentUserRoleAndTenant();
  if (!userId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const { date, accion } = body as Record<string, any>;
  if (!fechaOk(date)) return NextResponse.json({ error: "Elige una fecha de hoy en adelante." }, { status: 400 });

  type Cambio = { barberId: string; desde: string | null; hasta: string | null }; // desde null = quitar
  const cambios: Cambio[] = accion === "restaurar"
    ? (Array.isArray(body.previo) ? body.previo : []).map((p: any) => ({ barberId: p?.barberId, desde: p?.desde || null, hasta: p?.hasta || null }))
    : (Array.isArray(body.barberIds) ? body.barberIds : []).map((id: any) => ({ barberId: id, desde: accion === "quitar" ? null : body.desde, hasta: accion === "quitar" ? null : body.hasta }));
  if (!cambios.length || cambios.length > 60) return NextResponse.json({ error: "Elige al menos un profesional." }, { status: 400 });
  for (const c of cambios) {
    if (typeof c.barberId !== "string" || !/^[0-9a-f-]{36}$/i.test(c.barberId)) return NextResponse.json({ error: "Profesional no válido" }, { status: 400 });
    if (c.desde !== null && !(HORA.test(c.desde) && HORA.test(c.hasta || "") && (c.hasta as string) > c.desde)) return NextResponse.json({ error: "Revisa las horas: la de término debe ser después de la de inicio." }, { status: 400 });
    const motivo = await motivoSinPermiso(c.barberId);
    if (motivo) return NextResponse.json({ error: motivo }, { status: 403 });
  }

  const sb = createAdminSupabase();
  const ids = cambios.map((c) => c.barberId);
  const { data: perfiles } = await sb.from("profiles").select("id, tenant_id").in("id", ids);
  const negocio = new Map(((perfiles as any[]) || []).map((p) => [p.id, p.tenant_id as string]));
  const antes = await diasExtra(sb, ids, date, date);
  const previo = ids.map((id) => { const a = antes.find((x) => x.barber_id === id); return { barberId: id, desde: a?.start_time || null, hasta: a?.end_time || null }; });

  const abrir = cambios.filter((c) => c.desde && negocio.get(c.barberId));
  const quitar = cambios.filter((c) => !c.desde).map((c) => c.barberId);
  const fallo = (e: any) => NextResponse.json({ error: /barber_extra_days/.test(e?.message || "") ? FALTA : "No pude guardarlo. Intenta de nuevo." }, { status: 500 });
  if (abrir.length) {
    const { error } = await sb.from("barber_extra_days").upsert(abrir.map((c) => ({ tenant_id: negocio.get(c.barberId), barber_id: c.barberId, date, start_time: c.desde, end_time: c.hasta, created_by: userId })), { onConflict: "barber_id,date" });
    if (error) return fallo(error);
  }
  if (quitar.length) {
    const { error } = await sb.from("barber_extra_days").delete().in("barber_id", quitar).eq("date", date);
    if (error) return fallo(error);
  }
  const { data: yo } = await sb.from("profiles").select("name").eq("id", userId).maybeSingle();
  const { error: auditoria } = await sb.from("audit_log").insert({
    action: "oti_dia_extra", entity_type: "profile", entity_id: ids[0], user_id: userId, reversible: false, user_name: (yo as any)?.name || "Usuario",
    description: `Oti: ${abrir.length ? "abrió" : "quitó"} un día extra (${date})`, metadata: { tenantId: negocio.get(ids[0]), date, cambios, previo },
  });
  if (auditoria) console.error("[oti dia extra] auditoria:", auditoria.message);
  return NextResponse.json({ ok: true, previo });
}
