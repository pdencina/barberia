import { grupoValido, MENSAJE_DOS_PERSONAS } from "@/lib/promo-grupo";
import { computeCouponDiscount } from "@/lib/coupon";
import { baseConDescuento, horaDeCita, motivoCuponNoValido } from "@/lib/cupon-reglas";
import { buscarClienteExistente, personaConocida } from "@/lib/cliente-existente";
import { getPlazoCambios } from "@/lib/cambio-cliente";
import { getClientColorTheme } from "@/lib/client-theme";
import { leerServiciosPublicos } from "@/lib/servicios-internos";
import { apptNoticeUrl, apptDayLabel } from "@/lib/appt-link";
import { isTenantSuspended, isBarberTenantSuspended, TENANT_SUSPENDED_MESSAGE } from "@/lib/tenant-suspension";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { sendBookingConfirmation } from "@/lib/resend";
import { tryConsumeQuota } from "@/lib/message-quota";
import { reservaBloqueada, MENSAJE_BLOQUEO } from "@/lib/inasistencias";
import { isSlotFull, exceededAfterInsert, getSlotCapacity, fechaCoincideConHora } from "@/lib/capacity";
import { blockConflict } from "@/lib/blocks";
import { parseWallClock } from "@/lib/wallclock";
import { isOnVacation } from "@/lib/vacations";
import { getWindowDays, isBeyondWindow } from "@/lib/booking-window";
import { notify } from "@/lib/notify";
import { limpiarHoldsVencidos } from "@/lib/deposit-hold";
import { cleanClientName } from "@/lib/client-name";
import { sanitizeAttribution } from "@/lib/ad-tracking";
import { cleanHeardFrom } from "@/lib/heard-from";

const isValidEmail = (e: unknown) => typeof e === "string" && /^\S+@\S+\.\S+$/.test(e.trim());

export async function POST(req: NextRequest) {
  const supabase = createAdminSupabase();
  const body = await req.json();
  const { serviceIds, serviceId, barberId, date, startTime, clientName: rawClientName, clientEmail, clientPhone, notes, marketingConsent } = body;
  // Sin "null"/"undefined" en el nombre (el formulario puede traerlo de una ficha importada con ese texto).
  const clientName = cleanClientName(rawClientName) || String(rawClientName || "").trim();

  // Support both single serviceId and array serviceIds
  const ids: string[] = serviceIds || (serviceId ? [serviceId] : []);

  // Validate required fields
  if (ids.length === 0 || !barberId || !date || !startTime || !clientName) {
    return NextResponse.json({ error: "Campos requeridos faltantes" }, { status: 400 });
  }

  // La fecha y la hora deben ser del mismo dia: si no, la cita quedaba en un dia y ocupaba el horario de otro (doble reserva).
  if (!fechaCoincideConHora(date, startTime)) {
    return NextResponse.json({ error: "La hora elegida no corresponde a esa fecha. Vuelve a elegir la hora." }, { status: 409 });
  }

  // El correo es obligatorio para quien reserva online. El personal con sesion (agenda del
  // profesional, clientes sin correo) queda fuera de la regla.
  if (!isValidEmail(clientEmail)) {
    const caller = await getCurrentUserRoleAndTenant();
    if (!caller.role) {
      return NextResponse.json({ error: "El correo es obligatorio" }, { status: 400 });
    }
  }

  // Get services details
  // Un servicio interno (extra que solo se cobra en el POS) no se puede reservar, aunque alguien mande su id.
  const { data: services } = await leerServiciosPublicos((cols) => supabase.from("services").select(cols).in("id", ids) as any, "id, name, price, duration");

  if (!services || services.length === 0 || services.length !== new Set(ids).size) {
    return NextResponse.json({ error: "Servicios no encontrados" }, { status: 404 });
  }

  // Check for custom barber prices
  const { data: customPrices } = await supabase
    .from("barber_services")
    .select("service_id, custom_price, custom_duration")
    .eq("barber_id", barberId)
    .in("service_id", ids);

  const customMap = new Map((customPrices || []).map((c) => [c.service_id, c]));

  // Apply custom prices/durations
  const resolvedServices = services.map((s) => {
    const custom = customMap.get(s.id);
    return {
      ...s,
      price: custom?.custom_price ? Number(custom.custom_price) : Number(s.price),
      duration: custom?.custom_duration || s.duration,
    };
  });

  const totalDuration = Math.max(5, resolvedServices.reduce((sum, s) => sum + s.duration, 0)); // si todo dura 0 min, bloque mínimo de 5
  const totalPrice = resolvedServices.reduce((sum, s) => sum + s.price, 0);
  const serviceNames = resolvedServices.map((s) => s.name).join(" + ");

  // Calculate end time
  const start = parseWallClock(startTime);
  const end = new Date(start.getTime() + totalDuration * 60000);

  // Check for conflicts (double booking prevention). Con "cupos por bloque" (solo
  // kinesiologia) un horario admite varias citas hasta llegar al cupo.
  await limpiarHoldsVencidos(supabase, { barberId, date }); // abonos sin pagar que ya vencieron (migracion 132)
  if (await isOnVacation(supabase, barberId, date)) {
    return NextResponse.json({ error: "El profesional no atiende ese día. Selecciona otra fecha." }, { status: 409 });
  }
  let { data: barberForCap } = await supabase.from("profiles").select("tenant_id, branch_id").eq("id", barberId).single() as { data: any };
  if (!barberForCap) ({ data: barberForCap } = await supabase.from("profiles").select("tenant_id").eq("id", barberId).single() as { data: any });
  // Inasistencias repetidas (migración 231): no reserva en línea. El equipo con sesión sí puede agendarle.
  if (barberForCap?.tenant_id && await reservaBloqueada(supabase, barberForCap.tenant_id, { phone: clientPhone, email: clientEmail })) {
    const quien = await getCurrentUserRoleAndTenant();
    if (!quien.role || quien.role === "client" || (quien.role !== "super_admin" && quien.tenantId !== barberForCap.tenant_id)) {
      return NextResponse.json({ error: MENSAJE_BLOQUEO }, { status: 409 });
    }
  }
  // Bloqueos del profesional: la pantalla no ofrece esas horas, pero la reserva tambien debe rechazarlas (antes solo las vacaciones y los cupos).
  {
    let { data: blks, error: blkErr } = (await supabase.from("barber_blocks").select("all_day, start_time, end_time, spots").eq("barber_id", barberId).eq("date", date)) as { data: any[] | null; error: any };
    if (blkErr) ({ data: blks } = await supabase.from("barber_blocks").select("all_day, start_time, end_time").eq("barber_id", barberId).eq("date", date)); // sin la migracion 102
    const cap = await getSlotCapacity(supabase, barberForCap?.tenant_id);
    const conflict = blockConflict(blks, cap, start.getUTCHours() * 60 + start.getUTCMinutes(), end.getUTCHours() * 60 + end.getUTCMinutes());
    if (conflict === "day") return NextResponse.json({ error: "El profesional no atiende ese día. Selecciona otra fecha." }, { status: 409 });
    if (conflict === "time") return NextResponse.json({ error: "Horario no disponible. Selecciona otro." }, { status: 409 });
  }
  if (isBeyondWindow(date, await getWindowDays(supabase, barberForCap?.tenant_id))) {
    return NextResponse.json({ error: "Esa fecha todavía no está disponible para reservar. Elige una más cercana." }, { status: 409 });
  }
  if (await isSlotFull(supabase, barberId, barberForCap?.tenant_id, date, start, end)) {
    return NextResponse.json({ error: "Horario no disponible. Selecciona otro." }, { status: 409 });
  }

  // Código promocional escrito al reservar (migración 182): se valida en el servidor; si no sirve, se avisa antes de crear la cita.
  let cuponId: string | null = null;
  let cuponFila: any = null;
  let cuponGrupo: string | null = null;
  const codigoPromo = String(body.couponCode || "").trim().toUpperCase().slice(0, 40);
  if (codigoPromo) {
    const { data: c } = await supabase.from("coupons").select("*").eq("code", codigoPromo).eq("tenant_id", barberForCap?.tenant_id).maybeSingle();
    const motivo = c ? motivoCuponNoValido(c as any, { barberId, fecha: date, hora: horaDeCita(start.toISOString()), serviceIds: resolvedServices.map((s) => s.id) }) : "Código no encontrado.";
    if (motivo) return NextResponse.json({ error: `${motivo} Quítalo o cámbialo para confirmar.`, code: "coupon" }, { status: 409 });
    const grupoId = grupoValido(body.grupoPromo);
    if (Number((c as any).conditions?.personas) === 2 && !grupoId) return NextResponse.json({ error: MENSAJE_DOS_PERSONAS, code: "coupon" }, { status: 409 });
    cuponGrupo = grupoId;
    cuponId = (c as any).id;
    cuponFila = c;
  }

  // Find or create client
  // Get tenant_id from barber
  const { data: barberData } = await supabase.from("profiles").select("tenant_id").eq("id", barberId).single();
  const tenantId = barberData?.tenant_id || null;
  if (await isTenantSuspended(supabase, tenantId)) {
    return NextResponse.json({ error: TENANT_SUSPENDED_MESSAGE, code: "tenant_suspended" }, { status: 403 });
  }

  // Consentimiento para promociones (Ley 21.719, migracion 101): casilla MARCADA por defecto en la pagina (la persona la desmarca). Un cliente nuevo queda con
  // lo que eligio; uno que ya existia solo cambia si ahora acepta. Si la migracion aun no esta, se ignora.
  const consentNew: Record<string, any> = { marketing_consent: marketingConsent === true, marketing_consent_at: new Date().toISOString() };
  const insertClient = async (row: Record<string, any>) => {
    let r = await supabase.from("clients").insert({ ...row, ...consentNew }).select("id").single();
    if (r.error && /marketing_consent/i.test(r.error.message)) r = await supabase.from("clients").insert(row).select("id").single();
    return r;
  };

  // Origen del anuncio (migracion 112): solo se guarda si el negocio activo el seguimiento. Si falta la migracion, no pasa nada.
  const adAttr = sanitizeAttribution(body.adAttribution);
  const heardFrom = cleanHeardFrom(body.heardFrom);
  // Ya no hay interruptor: si el link trae etiquetas de anuncio, se guardan siempre (son solo utm y fbclid, sin datos personales).
  // Si falta la migracion 112 el guardado falla en silencio y la reserva sigue igual.
  const trackAds = !!adAttr;

  // Acompañante sin correo propio (promo de 2): el correo es el de quien reservó; no sirve para reconocer su ficha ni se le guarda.
  const correoPropio = cuponGrupo && body.correoPrestado === true ? null : clientEmail;
  let clientId: string;
  let clientIsNew = false;
  // Se reutiliza la ficha de la persona (mismo celular o correo y mismo primer nombre); un familiar con el mismo celular pero otro nombre queda aparte.
  const existingClient = await buscarClienteExistente(supabase, tenantId, { name: clientName, phone: clientPhone, email: correoPropio });
  // «Realmente nuevo» (migración 221): ninguna ficha del negocio con ese celular (o correo, sin celular), ni siquiera de otro nombre (familiar).
  // Solo a esas personas se les guarda «¿Cómo nos conociste?» y el origen del anuncio; así la publicidad no se contamina.
  const personaNueva = !existingClient && !(await personaConocida(supabase, tenantId, { phone: clientPhone, email: correoPropio }));
  if (existingClient) {
    clientId = existingClient.id;
    // Se actualizan los datos de contacto que la persona acaba de escribir
    const contacto: Record<string, any> = {};
    if (clientPhone) contacto.phone = clientPhone;
    if (correoPropio) contacto.email = correoPropio;
    if (Object.keys(contacto).length) await supabase.from("clients").update(contacto).eq("id", clientId);
    if (marketingConsent === true) {
      await supabase.from("clients").update(consentNew).eq("id", clientId); // si falta la migracion 101, no pasa nada
    }
    // Su origen ORIGINAL no se pisa: solo se completa si estaba vacío (clientes que ya existían y aún no tenían origen).
    // (Quien ya tenía ficha es una persona conocida: su respuesta y su anuncio no cuentan como cliente nuevo, así que no se guardan.)
  } else {
    // Punto 10 (Pablo): cliente nuevo que se creo solo reservando por link -> origen "link".
    // Solo se marca al CREAR el cliente; uno que ya existia conserva su origen original.
    const { data: newClient } = await insertClient({ name: clientName, email: correoPropio || null, phone: clientPhone || null, tenant_id: tenantId, acquisition_source: "link" });
    clientId = newClient!.id;
    clientIsNew = true;
    if (heardFrom && personaNueva) await supabase.from("clients").update({ heard_from: heardFrom }).eq("id", clientId); // si falta la migración 208, no pasa nada
  }
  if (trackAds && clientIsNew && personaNueva) {
    await supabase.from("clients").update({ first_ad_attribution: adAttr }).eq("id", clientId); // origen del cliente nuevo, una sola vez
  }

  // Create appointment
  const { data: appointment, error } = await supabase
    .from("appointments")
    .insert({
      client_id: clientId,
      barber_id: barberId,
      date,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      status: "scheduled",
      notes: notes || null,
      tenant_id: tenantId,
      source: "link", // Punto 10: reserva hecha por el cliente desde el link publico.
      ...(barberForCap?.branch_id ? { branch_id: barberForCap.branch_id } : {}), // sucursal del profesional
    })
    .select("id")
    .single();

  if (error) {
    return NextResponse.json({ error: "Error creando la cita" }, { status: 500 });
  }

  // Dos personas pueden reservar el ultimo cupo a la vez: si nos pasamos, esta cita se deshace.
  if (await exceededAfterInsert(supabase, barberId, tenantId, date, start, end, appointment!.id)) {
    await supabase.from("appointments").delete().eq("id", appointment!.id);
    return NextResponse.json({ error: "Horario no disponible. Selecciona otro." }, { status: 409 });
  }

  if (cuponId && cuponGrupo) {
    const { error: eg } = await supabase.from("appointments").update({ coupon_group: cuponGrupo }).eq("id", appointment!.id);
    if (eg) console.error("[reserva] falta la migración 185:", eg.message);
  }
  if (cuponId) {
    await supabase.from("appointments").update({ coupon_id: cuponId }).eq("id", appointment!.id); // si falta la migración 182, no pasa nada
  }

  if (trackAds) {
    await supabase.from("appointments").update({ ad_attribution: adAttr }).eq("id", appointment!.id); // origen de esta reserva
  }

  // Marca de "primer profesional disponible" (migracion 095): sirve para medir el cumplimiento
  // semanal de las metas. Si la columna aun no existe, simplemente no se marca.
  if (body.autoAssigned === true) {
    await supabase.from("appointments").update({ auto_assigned: true }).eq("id", appointment!.id);
  }

  // Add services to appointment
  const serviceInserts = resolvedServices.map((s) => ({
    appointment_id: appointment!.id,
    service_id: s.id,
    price: s.price,
  }));
  await supabase.from("appointment_services").insert(serviceInserts);

  // Get barber name + email (name for the client's email, email to notify the barber).
  const { data: barber } = await supabase
    .from("profiles")
    .select("name, email")
    .eq("id", barberId)
    .single();

  // Business logo for the confirmation email (so it shows the salon's brand, not the
  // generic re-booking logo).
  let businessLogoUrl: string | null = null;
  let businessPhone: string | null = null;
  if (tenantId) {
    const { data: tenantRow } = await supabase.from("tenants").select("logo_url, phone").eq("id", tenantId).single();
    businessLogoUrl = tenantRow?.logo_url || null;
    businessPhone = (tenantRow as any)?.phone || null;
  }

  // Send confirmation email (non-blocking). Cuenta contra el cupo de correos del negocio
  // (Nico, 27-sep: confirmaciones si cuentan) — si ya lo agoto, no se envia.
  if (clientEmail) {
    try {
      const allowed = !tenantId || (await tryConsumeQuota(tenantId, "email", "confirmation"));
      if (allowed) {
        await sendBookingConfirmation({
          colorTheme: await getClientColorTheme(supabase, tenantId),
          to: clientEmail,
          clientName,
          barberName: barber?.name || "Tu profesional",
          serviceName: serviceNames,
          date: start,
          duration: totalDuration,
          price: totalPrice,
          appointmentId: appointment!.id,
          businessLogoUrl,
          businessPhone,
          changeHours: await getPlazoCambios(supabase, tenantId),
        });
      } else {
        console.warn(`Cupo de correos agotado para tenant ${tenantId}, no se envia confirmacion a ${clientEmail}`);
      }
    } catch (e) {
      console.error("Error sending confirmation email:", e);
    }
  }

  // Notify the assigned barber AND the business's reception/admins by push. The old
  // call passed no recipient, so /api/push/send rejected it and nobody was notified.
  try {
    await notify({
      tenantId, kind: "appointment_new", professionalId: barberId,
      userIds: [barberId], // the professional who got the appointment
      roles: ["admin", "receptionist"], // + reception/admins of this business
      title: "🚀 ¡Te agendaron una cita!",
      body: `${clientName} reservó ${serviceNames} el ${apptDayLabel(start.toISOString().slice(0, 10))} a las ${start.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}.`,
      url: apptNoticeUrl(appointment!.id, start.toISOString().slice(0, 10)),
    });
  } catch (e) {
    console.error("Error sending push:", e);
  }

  // Also email the barber (reliable channel, works without browser notifications).
  if (barber?.email) {
    try {
      const { sendBarberNewAppointment } = await import("@/lib/resend");
      await sendBarberNewAppointment({
        to: barber.email,
        barberName: barber.name || "Profesional",
        clientName,
        serviceName: serviceNames,
        date: start,
        businessLogoUrl,
      });
    } catch (e) {
      console.error("Error emailing barber (public booking):", e);
    }
  }

  const baseCupon = cuponFila ? baseConDescuento(cuponFila.conditions, resolvedServices, totalPrice) : 0;
  return NextResponse.json({
    success: true,
    promo: cuponFila ? { code: cuponFila.code, discount: Math.min(baseCupon, computeCouponDiscount(cuponFila, baseCupon)) } : null,
    appointmentId: appointment!.id,
    message: "Cita agendada exitosamente",
  });
}
