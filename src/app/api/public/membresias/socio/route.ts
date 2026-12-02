import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { publicAvailability } from "@/lib/public-availability";
import { aHoraPared } from "@/lib/cancel-reasons";
import { parseWallClock } from "@/lib/wallclock";
import type { AjustesPlan } from "@/lib/membresias";
import { cupos, puedeMover, validarFecha, validarHora } from "@/lib/membresias-reglas";
import { contexto } from "@/lib/membresias-socio";
import { POST as reservarPublico } from "@/app/api/public/book/route";
import { POST as reagendarPublico } from "@/app/api/public/reschedule/route";

// Área del socio: entra con su correo y su código de cliente y agenda o mueve las citas de su membresía.
// Todas las reglas se validan aquí (membresias-reglas.ts) y la cita se crea/mueve con las mismas rutas
// de la reserva pública, así se respetan horarios, bloqueos, vacaciones y choques como siempre.
// POST { slug, email, codigo, accion: "ver" | "horas" | "agendar" | "mover", ... }
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

async function entrar(sb: any, b: any) {
  const email = String(b.email || "").trim().toLowerCase();
  const codigo = String(b.codigo || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!email || codigo.length !== 6) return { error: fail("Escribe tu correo y tu código de 6 caracteres") };
  const { data: t } = await sb.from("tenants").select("id, name, slug, logo_url").eq("slug", String(b.slug || "")).eq("active", true).maybeSingle();
  if (!t) return { error: fail("Negocio no encontrado", 404) };
  const { data: lista } = await sb.from("membership_members").select("*").eq("tenant_id", t.id).ilike("client_email", email).in("status", ["active", "past_due"]).order("created_at", { ascending: false });
  const socios = lista || [];
  if (!socios.length) return { error: fail("No encontramos una membresía activa con ese correo", 404) };
  // Freno contra adivinar: 5 intentos fallidos bloquean 15 minutos.
  if (socios.some((s: any) => s.code_locked_until && new Date(s.code_locked_until) > new Date())) return { error: fail("Demasiados intentos. Espera 15 minutos.", 429) };
  const s = socios.find((x: any) => x.member_code === codigo);
  if (!s) {
    for (const x of socios) {
      const f = (x.code_failures || 0) + 1;
      await sb.from("membership_members").update({ code_failures: f >= 5 ? 0 : f, code_locked_until: f >= 5 ? new Date(Date.now() + 15 * 60_000).toISOString() : null }).eq("id", x.id);
    }
    return { error: fail("Código incorrecto", 401) };
  }
  if (s.code_failures) await sb.from("membership_members").update({ code_failures: 0 }).eq("id", s.id);
  if (s.status !== "active") return { error: fail("Tu membresía tiene un pago pendiente. Revisa tu medio de pago en Mercado Pago o contacta al negocio.", 402) };
  return { t, s };
}

async function profesionales(sb: any, tenantId: string, ids: string[]) {
  let q = sb.from("profiles").select("id, name, avatar_url").eq("tenant_id", tenantId).eq("active", true).or("role.eq.barber,and(role.in.(admin,super_admin),also_attends_clients.eq.true)");
  if (ids.length) q = q.in("id", ids);
  const { data } = await q.order("name");
  return data || [];
}

async function horasLibres(req: NextRequest, barberId: string, date: string, duration: number, ajustes: AjustesPlan) {
  const url = new URL("/api/public/availability", req.url);
  url.search = new URLSearchParams({ barberId, date, duration: String(duration) }).toString();
  const r = await publicAvailability(new NextRequest(url));
  const d = await r.json().catch(() => ({}));
  return (Array.isArray(d.slots) ? d.slots : []).filter((x: string) => !validarHora(ajustes, x.slice(11, 16)));
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const sb = createAdminSupabase();
  const e = await entrar(sb, b);
  if ("error" in e) return e.error;
  const { t, s } = e;
  const { ctx, ajustes, citas } = await contexto(sb, s);
  const meses = s.price_kind === "prepago" ? s.months : 1;
  const incluidos = (s.plan_snapshot?.servicios || []).filter((x: any) => x.role === "principal");

  if (b.accion === "ver" || !b.accion) {
    const pros = await profesionales(sb, t.id, ajustes.profesionalIds);
    return NextResponse.json({
      negocio: t, nombre: s.client_name, plan: s.plan_snapshot?.name, periodo: { inicio: ctx.periodoInicio, fin: ctx.periodoFin },
      cupos: cupos(ctx, meses).map((c) => ({ ...c, name: incluidos.find((x: any) => x.service_id === c.serviceId)?.name || "Servicio" })),
      citas: citas.map((f: any) => ({ id: f.appointment_id, fecha: f.appointments.date, inicio: f.appointments.start_time, estado: f.appointments.status, profesional: f.appointments.barber?.name || "", servicio: incluidos.find((x: any) => x.service_id === f.service_id)?.name || "" }))
        .sort((x: any, y: any) => (x.inicio < y.inicio ? -1 : 1)),
      profesionales: pros,
      reglas: { dias: ajustes.dias, horaDesde: ajustes.horaDesde, horaHasta: ajustes.horaHasta, rangos: ajustes.rangos, siguientes: ajustes.siguientes, mover: ajustes.mover, reserva: ajustes.reserva },
    });
  }

  const date = String(b.date || "");
  if (!FECHA.test(date)) return fail("Elige una fecha");

  if (b.accion === "horas" || b.accion === "agendar") {
    const serviceId = String(b.serviceId || ""), barberId = String(b.barberId || "");
    if (!incluidos.some((x: any) => x.service_id === serviceId)) return fail("Ese servicio no está incluido en tu membresía");
    const pros = await profesionales(sb, t.id, ajustes.profesionalIds);
    if (!pros.some((p: any) => p.id === barberId)) return fail("Elige un profesional de la lista");
    const motivo = validarFecha(ctx, date, serviceId, barberId, undefined, meses);
    if (motivo) return b.accion === "horas" ? NextResponse.json({ slots: [], motivo }) : fail(motivo, 409);
    const { data: svc } = await sb.from("services").select("duration").eq("id", serviceId).eq("tenant_id", t.id).maybeSingle();
    const slots = await horasLibres(req, barberId, date, Number(svc?.duration) || 45, ajustes);
    if (b.accion === "horas") return NextResponse.json({ slots, motivo: slots.length ? null : "No quedan horas ese día dentro del horario de tu membresía." });

    const start = String(b.start || "");
    if (!slots.includes(start)) return fail("Esa hora ya no está disponible. Elige otra.", 409);
    const r = await reservarPublico(new NextRequest(new URL("/api/public/book", req.url), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serviceIds: [serviceId], barberId, date, startTime: start, clientName: s.client_name, clientEmail: s.client_email, clientPhone: s.client_phone || undefined, notes: `Membresía ${s.plan_snapshot?.name || ""} · código ${s.member_code}` }),
    }));
    const d = await r.json().catch(() => ({}));
    const apptId = d?.appointment?.id || d?.appointmentId || d?.id;
    if (!r.ok || !apptId) return fail(d?.error || "No se pudo agendar", r.status || 500);
    await sb.from("membership_bookings").insert({ member_id: s.id, tenant_id: t.id, appointment_id: apptId, service_id: serviceId, period_start: s.period_start });
    // Ya se pagó online con la membresía: la cita queda en $0 para que no aparezca cobro pendiente en caja ni en el tótem.
    await sb.from("appointment_services").update({ price: 0 }).eq("appointment_id", apptId);
    // Segunda revisión del cupo: dos pestañas al mismo tiempo podían pasar la primera.
    const { ctx: despues } = await contexto(sb, s);
    const c = cupos(despues, meses).find((x) => x.serviceId === serviceId);
    if (c && c.usadas > c.total) {
      await sb.from("appointments").update({ status: "cancelled" }).eq("id", apptId);
      await sb.from("membership_bookings").delete().eq("appointment_id", apptId);
      return fail("Ya usaste todas las sesiones de ese servicio en este período.", 409);
    }
    return NextResponse.json({ ok: true, id: apptId });
  }

  if (b.accion === "mover") {
    const cita = citas.find((f: any) => f.appointment_id === b.citaId);
    if (!cita) return fail("Cita no encontrada", 404);
    const a = cita.appointments;
    const faltan = (parseWallClock(a.start_time).getTime() - aHoraPared(new Date()).getTime()) / 3600_000;
    const noMover = puedeMover(ajustes, faltan);
    if (noMover) return fail(noMover, 409);
    const motivo = validarFecha(ctx, date, cita.service_id, a.barber_id, a.id, meses);
    if (motivo) return fail(motivo, 409);
    const start = String(b.start || "");
    if (b.soloHoras) {
      // Horas libres ese día para esta misma cita (la ruta de reagendar no cuenta la propia cita como ocupada).
      const url = new URL("/api/public/reschedule", req.url);
      url.search = new URLSearchParams({ id: a.id, date }).toString();
      const { GET } = await import("@/app/api/public/reschedule/route");
      const r = await GET(new NextRequest(url));
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return fail(d?.error || "No se pudieron ver las horas", r.status);
      return NextResponse.json({ slots: (d.slots || []).filter((x: string) => !validarHora(ajustes, x.slice(11, 16))) });
    }
    const fueraHorario = validarHora(ajustes, start.slice(11, 16));
    if (fueraHorario) return fail(fueraHorario, 409);
    const r = await reagendarPublico(new NextRequest(new URL("/api/public/reschedule", req.url), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appointmentId: a.id, date, start, expectedStart: a.start_time }),
    }));
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return fail(d?.error || "No se pudo mover la hora", r.status);
    return NextResponse.json({ ok: true });
  }

  return fail("Acción no válida");
}
