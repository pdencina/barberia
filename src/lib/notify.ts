import { createAdminSupabase } from "@/lib/supabase/server";
import { sendPush } from "@/lib/push";

// Centro de notificaciones. Una sola función para avisar a personas del equipo:
//  - si el negocio activó el centro (tenants.notification_center_enabled): guarda el aviso en la bandeja de cada
//    persona (respetando sus preferencias) y envía el push con texto seguro para la pantalla bloqueada;
//  - si NO lo activó: se comporta exactamente como antes (solo el push, sin guardar nada).
// Nunca lanza errores: un aviso que falla no debe romper una venta, una cita ni un cobro.

export type NotifyKind =
  | "appointment_new" | "appointment_changed" | "client_arrived"
  | "planilla_created" | "planilla_approved" | "salary_paid"
  | "announcement" | "cash_problem" | "supply_request"
  | "cash_closed" | "cash_mismatch" | "deposit_conflict" | "kiosk_payment"
  | "vacation_request" | "vacation_decision" | "deposit_rejected"
  | "whatsapp_attention";

// `essential`: no se puede silenciar. `generic`: texto para pantalla bloqueada (sin nombres ni montos).
export const NOTIFY_KINDS: Record<NotifyKind, { label: string; essential: boolean; generic: { title: string; body: string } }> = {
  appointment_new:     { label: "Nuevas citas", essential: false, generic: { title: "Nueva cita agendada", body: "Abre la app para ver el detalle." } },
  appointment_changed: { label: "Citas canceladas o cambiadas", essential: false, generic: { title: "Cambió una de tus citas", body: "Abre la app para ver el detalle." } },
  client_arrived:      { label: "Cliente llegó", essential: false, generic: { title: "Tu cliente llegó", body: "Te está esperando." } },
  planilla_created:    { label: "Descuento por planilla por aprobar", essential: true, generic: { title: "Descuento por planilla por aprobar", body: "Hay un código pendiente." } },
  planilla_approved:   { label: "Descuento por planilla aprobado", essential: true, generic: { title: "Se aprobó un descuento por planilla", body: "Abre la app para ver el detalle." } },
  salary_paid:         { label: "Tu sueldo está disponible", essential: true, generic: { title: "Tu sueldo ya está disponible", body: "Abre la app para verlo." } },
  announcement:        { label: "Avisos del administrador", essential: true, generic: { title: "Nuevo aviso de tu negocio", body: "Abre la app para leerlo." } },
  cash_problem:        { label: "Problemas de caja", essential: true, generic: { title: "Se reportó un problema de caja", body: "Revísalo en la app." } },
  supply_request:      { label: "Solicitudes de insumos", essential: false, generic: { title: "Nueva solicitud de insumos", body: "Revísala en la app." } },
  cash_closed:         { label: "Cierre de caja (cuadró)", essential: false, generic: { title: "Se cerró una caja", body: "Abre la app para ver el detalle." } },
  kiosk_payment:       { label: "Pagos hechos desde el tótem", essential: true, generic: { title: "Un cliente pagó desde el tótem", body: "Abre la app para ver el detalle." } },
  deposit_conflict:    { label: "Abono pagado con horario ocupado", essential: true, generic: { title: "Un abono necesita tu atención", body: "Revísalo en la app." } },
  deposit_rejected:    { label: "Abonos rechazados", essential: false, generic: { title: "Un cliente no pudo pagar su abono", body: "Revísalo en la app." } },
  vacation_request:    { label: "Solicitudes de vacaciones", essential: false, generic: { title: "Nueva solicitud de vacaciones", body: "Revísala en la app." } },
  vacation_decision:   { label: "Respuesta a tus vacaciones", essential: true, generic: { title: "Respondieron tu solicitud de vacaciones", body: "Abre la app para verla." } },
  whatsapp_attention:  { label: "Clientes de WhatsApp que necesitan atención", essential: true, generic: { title: "Un cliente necesita atención por WhatsApp", body: "Revisa las conversaciones." } },
  cash_mismatch:       { label: "Cierre de caja con diferencia", essential: true, generic: { title: "Una caja cerró con diferencia", body: "Revísala en la app." } },
};

export interface NotifyInput {
  tenantId: string | null | undefined;
  kind: NotifyKind;
  userIds?: string[];
  roles?: string[];                 // + todos los activos del negocio con alguno de estos roles
  title: string;                    // texto completo (bandeja)
  body?: string;
  url?: string;                     // ruta interna al tocar el aviso
  pushTitle?: string;               // si se indica, reemplaza el texto del push (por defecto el mismo de la bandeja)
  pushBody?: string;
  requiresAck?: boolean;
  groupId?: string;
  professionalId?: string | null;   // profesional al que se refiere el aviso (cita): se filtra segun lo que cada persona eligio recibir
  createdBy?: string | null;
  createdByName?: string | null;
}

// Hora de Chile "HH:MM" (para el horario de silencio).
function chileHHMM(): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const h = parts.find((p) => p.type === "hour")?.value || "00";
  const m = parts.find((p) => p.type === "minute")?.value || "00";
  return `${h === "24" ? "00" : h}:${m}`;
}

export function inQuietHours(now: string, start?: string | null, end?: string | null): boolean {
  if (!start || !end || start === end) return false;
  return start < end ? now >= start && now < end : now >= start || now < end; // cruza medianoche (22:00 a 08:00)
}

// ¿Esta persona quiere el aviso de una cita de ese profesional? (el aviso de SU propia cita siempre llega)
export function wantsProfessional(pref: { pro_filter_mode?: string; pro_filter_ids?: string[] } | undefined, userId: string, professionalId: string): boolean {
  const mode = pref?.pro_filter_mode || "all";
  if (mode === "all" || userId === professionalId) return true;
  if (mode === "selected") return (pref?.pro_filter_ids || []).includes(professionalId);
  return false; // "own": solo las suyas
}

export interface NotifyResult { stored: number; pushed: number; centerEnabled: boolean }

export async function notify(input: NotifyInput): Promise<NotifyResult> {
  const out: NotifyResult = { stored: 0, pushed: 0, centerEnabled: false };
  try {
    if (!input.tenantId) return out;
    const supabase = createAdminSupabase();
    const meta = NOTIFY_KINDS[input.kind];

    // Destinatarios
    const ids = new Set<string>((input.userIds || []).filter(Boolean));
    if (input.roles && input.roles.length > 0) {
      const { data: staff } = await supabase.from("profiles").select("id").eq("tenant_id", input.tenantId).in("role", input.roles).eq("active", true);
      (staff || []).forEach((s: any) => ids.add(s.id));
    }
    if (input.createdBy) ids.delete(input.createdBy); // quien lo envía no se avisa a sí mismo
    if (ids.size === 0) return out;
    let recipients = Array.from(ids);

    // ¿El negocio activó el centro? (si falta la migración 100, se trata como apagado)
    const { data: t, error: tErr } = await supabase.from("tenants").select("notification_center_enabled").eq("id", input.tenantId).maybeSingle();
    out.centerEnabled = !tErr && !!(t as any)?.notification_center_enabled;

    if (!out.centerEnabled) {
      // Comportamiento de siempre: solo push.
      const r = await sendPush({ userIds: recipients, title: input.pushTitle || input.title, body: input.pushBody ?? input.body, url: input.url, onlyTenantId: input.tenantId });
      out.pushed = r.sent;
      return out;
    }

    // Preferencias de cada persona
    // Con la migracion 114 vienen tambien los profesionales elegidos; sin ella se reintenta sin esas columnas.
    let prefsRows: any[] | null = null;
    const withFilter = await supabase.from("notification_preferences").select("user_id, muted_kinds, quiet_start, quiet_end, hide_details, pro_filter_mode, pro_filter_ids").in("user_id", recipients);
    if (!withFilter.error) prefsRows = withFilter.data as any[];
    else prefsRows = ((await supabase.from("notification_preferences").select("user_id, muted_kinds, quiet_start, quiet_end, hide_details").in("user_id", recipients)).data as any[]) || [];
    const prefs = new Map<string, any>((prefsRows || []).map((p: any) => [p.user_id, p]));
    if (!meta.essential) {
      recipients = recipients.filter((id) => !(prefs.get(id)?.muted_kinds || []).includes(input.kind));
    }
    // "De que profesionales quiero recibir avisos": todos (por defecto), solo los mios o los mios + algunos.
    if (input.professionalId) {
      recipients = recipients.filter((id) => wantsProfessional(prefs.get(id), id, input.professionalId as string));
    }
    if (recipients.length === 0) return out;

    // Bandeja: una fila por persona
    const rows = recipients.map((id) => ({
      tenant_id: input.tenantId, user_id: id, kind: input.kind, title: input.title, body: input.body || null, url: input.url || null,
      requires_ack: !!input.requiresAck, group_id: input.groupId || null, created_by: input.createdBy || null, created_by_name: input.createdByName || null,
    }));
    const { error: insErr } = await supabase.from("notifications").insert(rows);
    if (insErr) console.error("[notify] no se pudo guardar en la bandeja:", insErr.message);
    else out.stored = rows.length;

    // Push: respeta el horario de silencio y el modo "sin detalles" de cada persona
    const now = chileHHMM();
    let pushed = 0;
    for (const id of recipients) {
      const p = prefs.get(id);
      if (inQuietHours(now, p?.quiet_start, p?.quiet_end)) continue;
      const hide = !!p?.hide_details;
      const r = await sendPush({
        userId: id,
        title: hide ? meta.generic.title : (input.pushTitle || input.title),
        body: hide ? meta.generic.body : (input.pushBody ?? input.body),
        url: input.url,
        onlyTenantId: input.tenantId,
      });
      pushed += r.sent;
    }
    out.pushed = pushed;
  } catch (e) {
    console.error("[notify] error ignorado:", e);
  }
  return out;
}
