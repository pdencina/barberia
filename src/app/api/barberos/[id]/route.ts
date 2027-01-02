import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, authorizeBarberManagement, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import { pinWriteFields } from "@/lib/pin";
import { esNegocioDeUnaPersona } from "@/lib/negocio-una-persona";
import { cambioUsaAsiento, puedeAgregarAsiento, MENSAJE_SIN_ASIENTOS } from "@/lib/seats";


// El slug del profesional es unico POR NEGOCIO (migracion 079), asi el link queda limpio
// (re-booking.cl/mi-salon/javier) aunque otro salon tenga un "javier".
async function uniqueBookingSlugForTenant(
  supabase: ReturnType<typeof createAdminSupabase>,
  name: string,
  userId: string,
  tenantId: string
): Promise<string> {
  const base = slugify(name || "profesional");
  let candidate = base;
  for (let n = 1; n <= 25; n++) {
    const { data: existing } = await supabase
      .from("profiles")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("booking_slug", candidate)
      .maybeSingle();
    if (!existing || existing.id === userId) return candidate;
    candidate = `${base}-${n + 1}`;
  }
  return `${base}-${userId.slice(0, 6)}`;
}

// GET: Get single professional profile
import { saveRateStep } from "@/lib/commission-rates";
import { todayInChile } from "@/lib/utils";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  // SEGURIDAD: devolvia el perfil completo (email, PIN, tarifas) sin login.
  const auth = await authorizeBarberManagement(params.id, { allowSelf: true });
  if (!auth.ok) return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const supabase = createAdminSupabase();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", params.id)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Link personal corto (re-booking.cl/<negocio>/<profesional>): la UI necesita el slug del
  // negocio y el del profesional. Se devuelven aqui (y se genera el del profesional si aun
  // no existe) para que el link nunca caiga al largo "/pro/<uuid>".
  let bookingSlug: string | null = data.booking_slug ?? null;
  if (!bookingSlug && data.tenant_id) {
    bookingSlug = await uniqueBookingSlugForTenant(supabase, data.name || "profesional", params.id, data.tenant_id);
    await supabase.from("profiles").update({ booking_slug: bookingSlug }).eq("id", params.id);
  }
  let tenantSlug: string | null = null;
  if (data.tenant_id) {
    const { data: t } = await supabase.from("tenants").select("slug").eq("id", data.tenant_id).single();
    tenantSlug = t?.slug ?? null;
  }
  // Nunca se manda al navegador la huella del PIN ni la clave temporal.
  const { personal_pin_hash: _h, temp_password: _t, ...safe } = data as any;
  // Dueño de un negocio de una sola persona: todo lo que vende es suyo, así que la pantalla no le pregunta por comisión ni arriendo.
  const soloDueno = (data as any).role === "admin" && !!(data as any).also_attends_clients && (await esNegocioDeUnaPersona(supabase, data.tenant_id));
  return NextResponse.json({ ...safe, booking_slug: bookingSlug, tenant_slug: tenantSlug, solo_dueno: soloDueno });
}

// PATCH: Update professional profile (mode, rates, etc.)
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  // SEGURIDAD: antes cualquiera podia editar cualquier perfil. Ahora: admin/recepcion del
  // mismo negocio (o super_admin); el propio profesional solo sus datos publicos.
  const auth = await authorizeBarberManagement(params.id, { allowSelf: true });
  if (!auth.ok) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const selfEditableFields = ["phone", "avatar_url", "bio", "specialties", "intro_video_url", "years_experience", "instagram"];
  // La cuenta de la plataforma (super admin) puede cambiar su propio nombre desde Mi Perfil.
  if (auth.self && (await getCurrentUserRoleAndTenant()).role === "super_admin") selfEditableFields.push("name");

  const supabase = createAdminSupabase();
  const body = await req.json();

  // Si el administrador es el UNICO que atiende clientes, no puede dejar de atender: el negocio se quedaria sin nadie para reservar
  // («No hay profesionales disponibles» en el link de reserva).
  if (body.also_attends_clients === false) {
    const { data: yo } = await supabase.from("profiles").select("role, tenant_id, also_attends_clients").eq("id", params.id).maybeSingle();
    if (yo?.role === "admin" && yo.also_attends_clients) {
      const { count: otros } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("tenant_id", yo.tenant_id).eq("active", true).eq("role", "barber").neq("id", params.id);
      if (!otros) return NextResponse.json({ error: "Eres la única persona que atiende en tu negocio: si dejas de atender, nadie podrá reservar contigo. Primero agrega a otro profesional." }, { status: 400 });
    }
  }

  // El administrador del negocio no se puede desactivar (se quedaria sin acceso). Solo Super admin puede.
  if (body.active === false && auth.role !== "super_admin") {
    const { data: objetivo } = await supabase.from("profiles").select("role").eq("id", params.id).maybeSingle();
    if (objetivo?.role === "admin") return NextResponse.json({ error: "La cuenta del administrador no se puede desactivar ni eliminar: perderías el acceso al negocio. Si no atiendes clientes, quítate de la agenda desde tu perfil." }, { status: 400 });
  }

  // Only allow updating specific fields
  const allowedFields = [
    "name", "email", "phone", "active", "work_mode",
    "commission_rate", "rental_daily_rate", "rental_min_days",
    "rental_max_days", "rental_deductions", "rental_notes",
    "personal_pin", "avatar_url", "bio", "specialties",
    "intro_video_url", "years_experience", "slot_duration",
    "also_attends_clients", "instagram", "rental_cash_to_barber", "birth_date",
    "manager_name", "sii_enabled", "tax_rate", "rental_cash_settle_from", "rental_transfer_to_barber", "branch_id",
  ];

  const update: Record<string, any> = {};
  for (const key of auth.self ? selfEditableFields : allowedFields) {
    if (body[key] !== undefined) update[key] = body[key];
  }
  // Sucursal del profesional: solo administración, y debe ser una sucursal de este mismo negocio (o vacío = sin sucursal asignada).
  if ("branch_id" in update) {
    if (auth.role !== "admin" && auth.role !== "super_admin") delete update.branch_id;
    else if (update.branch_id) {
      const { data: rama } = await supabase.from("branches").select("id, tenant_id").eq("id", String(update.branch_id)).maybeSingle();
      const { data: prof } = await supabase.from("profiles").select("tenant_id").eq("id", params.id).maybeSingle();
      if (!rama || !prof || rama.tenant_id !== prof.tenant_id) return NextResponse.json({ error: "Esa sucursal no es de este negocio" }, { status: 400 });
    } else update.branch_id = null;
  }
  // Impuesto/SII por profesional: solo el administrador (no el propio profesional ni recepcion).
  // Mes desde el que se descuenta el efectivo de caja del arriendo: solo administrador; null o el primer dia de un mes.
  if ("rental_cash_settle_from" in update) {
    const v = update.rental_cash_settle_from;
    if (auth.role !== "admin" && auth.role !== "super_admin") delete update.rental_cash_settle_from;
    else if (v !== null && !(typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])-01$/.test(v))) return NextResponse.json({ error: "Mes no valido" }, { status: 400 });
  }
  if (auth.role !== "admin" && auth.role !== "super_admin") {
    delete update.sii_enabled;
    delete update.tax_rate;
  }

  // PIN: se valida (4 dígitos o vacío) y se guarda junto con su huella.
  if ("personal_pin" in update) {
    const v = typeof update.personal_pin === "string" ? update.personal_pin.trim() : "";
    if (v && !/^\d{4}$/.test(v)) return NextResponse.json({ error: "El PIN debe tener 4 dígitos." }, { status: 400 });
    Object.assign(update, await pinWriteFields(supabase, v));
  }

  // Impuesto por profesional (migracion 117): 0, 15.25 o 19 (u otra tasa de honorarios futura). Apagado = tasa 0.
  if ("sii_enabled" in update) update.sii_enabled = update.sii_enabled === true;
  if ("tax_rate" in update) {
    const n = Number(update.tax_rate);
    update.tax_rate = Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : 0;
  }
  if (update.sii_enabled === false) update.tax_rate = 0;
  if (update.sii_enabled === true && Number(update.tax_rate) > 0 && Number(update.tax_rate) !== 19) {
    const { data: cur } = await supabase.from("profiles").select("tax_bearer").eq("id", params.id).maybeSingle();
    if ((cur as any)?.tax_bearer === "professional") {
      return NextResponse.json({ error: "Este profesional usa su propia cuenta SII (IVA). Primero pasa a “El negocio asume” para usar retención de honorarios." }, { status: 400 });
    }
  }

  // Fecha de nacimiento: solo se acepta YYYY-MM-DD; vacio la borra.
  if ("birth_date" in update) {
    const v = update.birth_date;
    update.birth_date = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
  }

  // Punto 14 (Pablo): red de seguridad para cualquier profesional que haya quedado sin
  // booking_slug (creado antes de que POST /api/barberos empezara a generarlo). Sin
  // slug, su link personal cae de vuelta al feo "/pro/{uuid}" para siempre. Se genera
  // aqui, de paso, la primera vez que se edita ese profesional — cualquier edicion, no
  // solo un cambio de nombre.
  const { data: current } = await supabase
    .from("profiles")
    .select("booking_slug, name, tenant_id")
    .eq("id", params.id)
    .single();
  if (current && !current.booking_slug && current.tenant_id) {
    update.booking_slug = await uniqueBookingSlugForTenant(
      supabase, update.name || current.name || "profesional", params.id, current.tenant_id
    );
  }

  // Reactivar a alguien, o marcar a un administrador como «atiende clientes», ocupa un asiento del plan: se valida antes de guardar.
  if (("active" in update || "also_attends_clients" in update) && auth.role !== "super_admin") {
    const { data: act } = await supabase.from("profiles").select("role, active, also_attends_clients, tenant_id").eq("id", params.id).maybeSingle();
    if (act?.tenant_id && cambioUsaAsiento(act as any, update)) {
      const est = await puedeAgregarAsiento(supabase, act.tenant_id, params.id);
      if (!est.ok) return NextResponse.json({ error: MENSAJE_SIN_ASIENTOS, code: "plan_limit" }, { status: 403 });
    }
  }

  // Cambio de % de comision: queda con fecha de inicio, para no recalcular lo anterior (migracion 232).
  if ("commission_rate" in update) {
    const n = Number(update.commission_rate);
    if (update.commission_rate !== null && Number.isFinite(n) && n >= 0 && n <= 100) {
      const desde = /^\d{4}-\d{2}-\d{2}$/.test(String(body.commission_from || "")) ? String(body.commission_from) : todayInChile();
      const step = await saveRateStep(supabase, params.id, n, desde);
      if (step.error) return NextResponse.json({ error: step.error }, { status: 500 });
    }
  }

  let { data, error } = await supabase
    .from("profiles")
    .update(update)
    .eq("id", params.id)
    .select()
    .single();

  // manager_name es una columna nueva (migracion 089). Si el SQL aun no se aplico, no se pierde el
  // resto de los cambios: se reintenta sin ese campo.
  if (error && "manager_name" in update && /manager_name/.test(error.message)) {
    const { manager_name: _omit, ...rest } = update;
    ({ data, error } = await supabase.from("profiles").update(rest).eq("id", params.id).select().single());
  }

  // sii_enabled/tax_rate son columnas nuevas (migracion 117): si aun no se aplica, no se pierde el resto.
  if (error && ("sii_enabled" in update || "tax_rate" in update) && /sii_enabled|tax_rate/.test(error.message)) {
    const { sii_enabled: _s, tax_rate: _r, ...rest } = update;
    ({ data, error } = await supabase.from("profiles").update(rest).eq("id", params.id).select().single());
    // Solo es un error si de verdad se queria encender el impuesto; con los valores por defecto (apagado) no se pierde nada
    // y el guardado del perfil debe salir normal aunque la migracion 117 aun no este en esta base.
    if (!error && update.sii_enabled === true) return NextResponse.json({ error: "Falta aplicar la migración 117 para guardar el impuesto" }, { status: 503 });
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const { personal_pin_hash: _ph, temp_password: _tp, ...safeData } = (data || {}) as any;
  return NextResponse.json(safeData);
}

// DELETE: Permanently purge a professional (auth account + profile row), freeing up
// their email to be reused. This is NOT the same as "Desactivar" (active=false) — that
// just hides them. Purging is only allowed when the professional has no real business
// history (appointments, sales, commissions, rental records, reviews), so we never
// silently destroy revenue/history data. If they have history, they must stay
// deactivated instead of purged.
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const barberId = params.id;
  const auth = await authorizeBarberManagement(barberId);
  if (!auth.ok || auth.role === "receptionist") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const supabase = createAdminSupabase();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, name, email, active, role")
    .eq("id", barberId)
    .single();

  if (!profile) {
    return NextResponse.json({ error: "Profesional no encontrado" }, { status: 404 });
  }

  // El administrador del negocio nunca se elimina desde aqui: quedaria un negocio sin nadie que pueda entrar. Solo Super admin puede.
  if ((profile as any).role === "admin" && auth.role !== "super_admin") {
    return NextResponse.json({ error: "La cuenta del administrador no se puede desactivar ni eliminar: perderías el acceso al negocio. Si no atiendes clientes, quítate de la agenda desde tu perfil." }, { status: 400 });
  }

  if (profile.active) {
    return NextResponse.json(
      { error: "Primero debes desactivar al profesional antes de eliminarlo definitivamente." },
      { status: 400 }
    );
  }

  // Check for real business history across every table that references this barber.
  const checks = await Promise.all([
    supabase.from("appointments").select("id", { count: "exact", head: true }).eq("barber_id", barberId),
    supabase.from("transactions").select("id", { count: "exact", head: true }).eq("barber_id", barberId),
    supabase.from("commissions").select("id", { count: "exact", head: true }).eq("barber_id", barberId),
    supabase.from("rental_records").select("id", { count: "exact", head: true }).eq("barber_id", barberId),
    supabase.from("reviews").select("id", { count: "exact", head: true }).eq("barber_id", barberId),
  ]);

  const totalHistory = checks.reduce((sum, c) => sum + (c.count || 0), 0);
  if (totalHistory > 0) {
    return NextResponse.json(
      {
        error: `${profile.name} tiene historial real (citas, ventas o comisiones) y no se puede eliminar definitivamente sin perder esos datos. Dejalo desactivado en su lugar.`,
      },
      { status: 409 }
    );
  }

  // Safe to purge: remove the auth account (frees the email) and the profile row.
  // Tables like barber_blocks, gallery, barber_service_assignments and barber_schedule
  // cascade-delete automatically (ON DELETE CASCADE) when the profile row is removed.
  const { error: authError } = await supabase.auth.admin.deleteUser(barberId);
  if (authError && !authError.message.toLowerCase().includes("not found")) {
    return NextResponse.json({ error: `No se pudo eliminar la cuenta: ${authError.message}` }, { status: 500 });
  }

  const { error: profileError } = await supabase.from("profiles").delete().eq("id", barberId);
  if (profileError) {
    return NextResponse.json({ error: `No se pudo eliminar el perfil: ${profileError.message}` }, { status: 500 });
  }

  return NextResponse.json({ success: true, purgedEmail: profile.email });
}
