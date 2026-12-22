import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, requireTenantRole } from "@/lib/supabase/server";
import { limpiarSecciones, generarCodigoNegocio } from "@/lib/totem";
import { enlaceWhatsapp, enlaceWeb } from "@/lib/totem-contacto";
import { resolverTerminal, hayMaquinaPersonal, tokensMercadoPago } from "@/lib/totem-terminal";

// GET/POST: configuracion del totem del negocio (solo administrador).
export async function GET(req: NextRequest) {
  const guard = await requireTenantRole(["admin", "super_admin"], new URL(req.url).searchParams.get("tenantId"));
  if (!guard.ok) return guard.response;
  const { data, error } = await createAdminSupabase().from("tenants").select("kiosk_code, kiosk_enabled, kiosk_unlocked, kiosk_pay_qr_enabled, kiosk_terminal_enabled, kiosk_info").eq("id", guard.tenantId).maybeSingle();
  if (error) {
    // Puede faltar solo la 165: se reintenta sin esa columna.
    const r2 = await createAdminSupabase().from("tenants").select("kiosk_code, kiosk_enabled, kiosk_unlocked, kiosk_info").eq("id", guard.tenantId).maybeSingle();
    if (!r2.error) return NextResponse.json({ desbloqueado: !!(r2.data as any)?.kiosk_unlocked, codigo: (r2.data as any)?.kiosk_code || null, enabled: !!(r2.data as any)?.kiosk_enabled, info: limpiarSecciones((r2.data as any)?.kiosk_info), pagoQr: false, falta165: true });
  }
  if (error) return NextResponse.json({ falta_migracion: true, codigo: null, desbloqueado: false, enabled: false, info: [] });
  return NextResponse.json({ desbloqueado: !!(data as any)?.kiosk_unlocked, codigo: (data as any)?.kiosk_code || null, enabled: !!(data as any)?.kiosk_enabled, info: limpiarSecciones((data as any)?.kiosk_info), pagoQr: !!(data as any)?.kiosk_pay_qr_enabled, pagoTerminal: !!(data as any)?.kiosk_terminal_enabled, ventaAuto: ((await createAdminSupabase().from("tenants").select("kiosk_auto_sale").eq("id", guard.tenantId).maybeSingle()).data as any)?.kiosk_auto_sale !== false, terminalListo: !!(await resolverTerminal(createAdminSupabase(), guard.tenantId)) || (await hayMaquinaPersonal(createAdminSupabase(), guard.tenantId)), mpListo: (await tokensMercadoPago(createAdminSupabase(), guard.tenantId, null, true)).length > 0, ...(await contactoGuardado(guard.tenantId)) });
}

// Valores guardados del QR de WhatsApp y de la web (vacío si no hay o falta la migración 173).
async function contactoGuardado(tenantId: string) {
  const { data, error } = await createAdminSupabase().from("tenants").select("kiosk_whatsapp, kiosk_web").eq("id", tenantId).maybeSingle();
  const m = await createAdminSupabase().from("tenants").select("kiosk_modules").eq("id", tenantId).maybeSingle(); // migración 175
  const e = await createAdminSupabase().from("tenants").select("kiosk_cash_enabled").eq("id", tenantId).maybeSingle(); // migración 181
  const pagoEfectivo = !!(e.data as any)?.kiosk_cash_enabled;
  const tm = await createAdminSupabase().from("tenants").select("kiosk_tema").eq("id", tenantId).maybeSingle(); // migración 223
  const tema = (tm.data as any)?.kiosk_tema || "";
  const modulos = !m.error && (m.data as any)?.kiosk_modules ? Number((m.data as any).kiosk_modules) : 1;
  return error ? { whatsapp: "", web: "", modulos, pagoEfectivo, tema } : { whatsapp: (data as any)?.kiosk_whatsapp || "", web: (data as any)?.kiosk_web || "", modulos, pagoEfectivo, tema };
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const guard = await requireTenantRole(["admin", "super_admin"], body.tenantId);
  if (!guard.ok) return guard.response;
  // Servicio aparte con costo mensual: solo el superadministrador lo desbloquea (Superadmin > Empresas > Editar).
  const { data: neg } = await createAdminSupabase().from("tenants").select("kiosk_unlocked").eq("id", guard.tenantId).maybeSingle();
  if (!(neg as any)?.kiosk_unlocked) return NextResponse.json({ error: "El tótem es un servicio aparte. Pide que lo activen para tu negocio." }, { status: 403 });
  const update: Record<string, any> = { kiosk_enabled: body.enabled === true, kiosk_info: limpiarSecciones(body.info) };
  if (typeof body.pagoQr === "boolean") update.kiosk_pay_qr_enabled = body.pagoQr; // apagado por defecto
  if (typeof body.pagoTerminal === "boolean") update.kiosk_terminal_enabled = body.pagoTerminal; // apagado por defecto
  if (typeof body.ventaAuto === "boolean") update.kiosk_auto_sale = body.ventaAuto; // registrar la venta sola al pagar (migración 169)
  // QR de WhatsApp y de la página web (migración 173): vacío = usa el teléfono y el sitio del negocio.
  if (typeof body.whatsapp === "string") {
    const v = body.whatsapp.trim();
    if (v && !enlaceWhatsapp(v)) return NextResponse.json({ error: "El número de WhatsApp no es válido (ej. +56 9 1234 5678)" }, { status: 400 });
    update.kiosk_whatsapp = v || null;
  }
  if (typeof body.web === "string") {
    const v = body.web.trim();
    if (v && !enlaceWeb(v)) return NextResponse.json({ error: "La dirección web no es válida (ej. www.mi-negocio.cl)" }, { status: 400 });
    update.kiosk_web = v || null;
  }
  // Cantidad de tótems (módulos) del local: 1 a 9 (migración 175).
  if (body.modulos !== undefined) {
    const n = Math.floor(Number(body.modulos));
    if (!(n >= 1 && n <= 9)) return NextResponse.json({ error: "La cantidad de tótems debe ser entre 1 y 9" }, { status: 400 });
    update.kiosk_modules = n;
  }
  if (typeof body.pagoEfectivo === "boolean") update.kiosk_cash_enabled = body.pagoEfectivo; // pago en efectivo en el tótem (migración 181)
  if (body.tema !== undefined) {
    if (body.tema !== "" && body.tema !== null && body.tema !== "navidad" && body.tema !== "ano_nuevo") return NextResponse.json({ error: "Tema no válido" }, { status: 400 });
    update.kiosk_tema = body.tema || null; // migración 223
  }
  if (body.nuevoCodigo === true) update.kiosk_code = generarCodigoNegocio(); // los equipos ya configurados dejan de abrir: hay que escribir el nuevo
  const { error } = await createAdminSupabase().from("tenants").update(update).eq("id", guard.tenantId);
  if (error) return NextResponse.json({ error: /kiosk/i.test(error.message) ? "Falta aplicar la migración 162 (o la 165)" : "No se pudo guardar" }, { status: 500 });
  return NextResponse.json({ ok: true, ...(update.kiosk_code ? { codigo: update.kiosk_code } : {}) });
}
