import { negocioConArchivos } from "@/lib/agente/archivos";
import { fichaDelContacto } from "@/lib/agente/ficha";
import { esMarcaPausa, MARCA_PAUSA } from "@/lib/agente/pausa";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { contextoChats } from "@/lib/agente/chats-acceso";
import { purgarChats, olvidarFlagChats, DIAS_CONSERVAR_CHATS } from "@/lib/agente/chats";
import { formatPhoneCL } from "@/lib/phone";
import { cerrarResueltos } from "@/lib/agente/caso-resuelto";
import { etiquetasDe, esperaDe, resumirDia, type MensajeResumen } from "@/lib/agente/resumen";
import { motivosAbiertos, saludDelDia } from "@/lib/agente/resumen-datos";
import { sinTokens } from "@/lib/agente/tokens-negocio";
import { ahoraChile } from "@/lib/agente/disponibilidad";
import { MARCA_CERRADO } from "@/lib/agente/resumen";
import { PROPOSITO_RECORDATORIO_CITA } from "@/lib/agente/acciones-cita";
import { paredSantiago } from "@/lib/agente/recordatorios-whatsapp";
import { normalizarTelefonoWhatsApp } from "@/lib/agente/whatsapp-meta";

// Conversaciones del agente de WhatsApp para el dueño. Solo administración; siempre del negocio de la sesión.
export const dynamic = "force-dynamic";
const falta = (e: any) => !!e && ["42P01", "42703", "PGRST205", "PGRST204"].includes(e.code);

export async function GET(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const db = createAdminSupabase();
  const ajuste = (columna: string) => db.from("agent_whatsapp_settings").select(columna).eq("tenant_id", c.tenantId).maybeSingle() as unknown as Promise<any>;
  const [, ajustes, comp, cer, seg, segCurso, negocio] = await Promise.all([purgarChats(db), ajuste("registrar_chats"), ajuste("comprension"), ajuste("cerebro"), ajuste("seguimiento_reservas"), ajuste("seguimiento_curso"), db.from("tenants").select("slug").eq("id", c.tenantId).maybeSingle()]);
  if (ajustes.error && falta(ajustes.error)) return NextResponse.json({ error: "Falta aplicar la migración 020" }, { status: 409 });
  const registrando = ajustes.data?.registrar_chats === true;
  const comprension = comp.error ? null : comp.data?.comprension === true; // null = falta la migración 188
  const cerebro = cer.error ? null : cer.data?.cerebro === true; // null = falta la migración 225
  const seguimiento = seg.error ? null : seg.data?.seguimiento_reservas === true; // null = falta la migración 226
  // Solo para el negocio que tiene curso cargado; null = no lo tiene, o falta la migración 227.
  const seguimientoCurso = segCurso.error || !negocioConArchivos(`https://www.re-booking.cl/b/${negocio.data?.slug ?? ""}`) ? null : segCurso.data?.seguimiento_curso === true;
  const contacto = req.nextUrl.searchParams.get("contacto");
  if (contacto) {
    if (!/^[a-f0-9]{16,128}$/.test(contacto)) return NextResponse.json({ error: "Conversación no válida" }, { status: 400 });
    let r: any = await db.from("agent_chats").select("id,direccion,tipo,texto,created_at,telefono,canal,usuario").eq("tenant_id", c.tenantId).eq("contact_hash", contacto).order("created_at", { ascending: false }).limit(300);
    if (r.error && falta(r.error)) r = await db.from("agent_chats").select("id,direccion,tipo,texto,created_at,telefono").eq("tenant_id", c.tenantId).eq("contact_hash", contacto).order("created_at", { ascending: false }).limit(300); // sin migración 210
    if (r.error) return falta(r.error) ? NextResponse.json({ error: "Falta aplicar la migración 020" }, { status: 409 }) : NextResponse.json({ error: "No se pudo leer" }, { status: 500 });
    const tel = ((r.data ?? []) as any[]).find((m) => m.telefono)?.telefono ?? null;
    const ficha = tel ? await fichaDelContacto(db, c.tenantId, tel) : null;
    const ig = ((r.data ?? []) as any[]).find((m) => m.canal === "instagram");
    return NextResponse.json({ registrando, dias: DIAS_CONSERVAR_CHATS, mensajes: (r.data ?? []).reverse(), ficha, canal: ig ? "instagram" : "whatsapp", usuario: ((r.data ?? []) as any[]).find((m) => m.usuario)?.usuario ?? null });
  }
  await cerrarResueltos(db, c.tenantId, Date.now()); // los que ya se arreglaron en la agenda dejan de esperar
  let r: any = await db.from("agent_chats").select("contact_hash,telefono,direccion,tipo,texto,created_at,canal,usuario").eq("tenant_id", c.tenantId).order("created_at", { ascending: false }).limit(2000);
  if (r.error && falta(r.error)) r = await db.from("agent_chats").select("contact_hash,telefono,direccion,tipo,texto,created_at").eq("tenant_id", c.tenantId).order("created_at", { ascending: false }).limit(2000); // sin migración 210
  if (r.error) return falta(r.error) ? NextResponse.json({ error: "Falta aplicar la migración 020" }, { status: 409 }) : NextResponse.json({ error: "No se pudo leer" }, { status: 500 });
  const grupos = new Map<string, { contacto: string; telefono: string | null; ultimo: any; total: number; entrantes: number; canal: string; usuario: string | null }>();
  const pausados = new Set<string>(); const vistos = new Set<string>();
  for (const m of (r.data ?? []) as any[]) { if (esMarcaPausa(m.texto) && !vistos.has(m.contact_hash)) { vistos.add(m.contact_hash); if (m.texto === MARCA_PAUSA) pausados.add(m.contact_hash); } }
  r.data = ((r.data ?? []) as any[]).filter((m) => !esMarcaPausa(m.texto)); // las marcas de pausa no son mensajes
  for (const m of (r.data ?? []) as any[]) {
    const g = grupos.get(m.contact_hash) ?? { contacto: m.contact_hash, telefono: m.telefono ?? null, ultimo: m, total: 0, entrantes: 0, canal: m.canal === "instagram" ? "instagram" : "whatsapp", usuario: m.usuario ?? null };
    if (g.ultimo.texto === MARCA_CERRADO && m.texto !== MARCA_CERRADO) g.ultimo = m; // la marca de cierre no es el último mensaje
    g.total++; if (m.direccion === "entrante") g.entrantes++; if (!g.telefono && m.telefono) g.telefono = m.telefono; if (!g.usuario && m.usuario) g.usuario = m.usuario;
    grupos.set(m.contact_hash, g);
  }
  const lista = Array.from(grupos.values()).slice(0, 100);
  // Resumen de hoy y etiquetas por conversación. El número del dueño no cuenta.
  const ahora = Date.now(), dia = ahoraChile(ahora).fecha;
  const admin = await db.from("agent_admin_contacts").select("telefono").eq("tenant_id", c.tenantId);
  const duenos = new Set(((admin.data ?? []) as any[]).map((x) => String(x.telefono)));
  const motivos = await motivosAbiertos(db, c.tenantId, ahora), abiertas = new Set(motivos.keys());
  const porContacto = new Map<string, MensajeResumen[]>();
  for (const m of (r.data ?? []) as MensajeResumen[]) { const l = porContacto.get(m.contact_hash); if (l) l.push(m); else porContacto.set(m.contact_hash, [m]); }
  const deClientes = ((r.data ?? []) as any[]).filter((m) => !duenos.has(String(grupos.get(m.contact_hash)?.telefono)));
  let salud = null;
  try { salud = await saludDelDia(db, c.tenantId, ahora); } catch { /* la lista sale igual */ }
  const resumen = { ...resumirDia(deClientes, abiertas, ahora, dia), salud };
  // Nombre del cliente, si el número coincide con uno de la ficha de clientes del negocio.
  const nombres = new Map<string, string>();
  const variantes = Array.from(new Set(lista.flatMap((g) => g.telefono ? [g.telefono, `+${g.telefono}`, formatPhoneCL(g.telefono), g.telefono.replace(/^56/, "")] : [])));
  if (variantes.length) {
    const cl = await db.from("clients").select("name,phone").eq("tenant_id", c.tenantId).in("phone", variantes).limit(300);
    for (const x of (cl.data ?? []) as any[]) { const d = String(x.phone ?? "").replace(/\D/g, ""); nombres.set(d, x.name); nombres.set(d.replace(/^56/, ""), x.name); }
  }
  // Citas futuras con la confirmación enviada y sin respuesta (para «Re-disparar»), por número de cliente.
  const porConfirmar = new Map<string, string>();
  const pend = await db.from("agent_reminder_deliveries")
    .select("appointment_id,appointment:appointments!appointment_id!inner(status,start_time,client:clients!client_id(phone))")
    .eq("tenant_id", c.tenantId).eq("channel", "whatsapp").eq("purpose", PROPOSITO_RECORDATORIO_CITA).eq("status", "aceptado_proveedor")
    .eq("appointment.status", "scheduled").gte("appointment.start_time", paredSantiago(ahora)).limit(300);
  for (const x of [...((pend.data ?? []) as any[])].sort((p, q) => String(q.appointment.start_time).localeCompare(String(p.appointment.start_time)))) {
    const tel = normalizarTelefonoWhatsApp(x.appointment?.client?.phone);
    if (tel) porConfirmar.set(tel, x.appointment_id); // queda la cita más próxima
  }
  const conversaciones = lista.map((g) => ({ ...g,
    espera: duenos.has(String(g.telefono)) ? null : esperaDe(porContacto.get(g.contacto) ?? [], motivos.get(g.contacto)),
    ultimoCliente: (porContacto.get(g.contacto) ?? []).find((m) => m.direccion === "entrante")?.created_at ?? null, pausado: pausados.has(g.contacto), porConfirmar: g.telefono ? (porConfirmar.get(g.telefono) ?? null) : null, etiquetas: duenos.has(String(g.telefono)) ? [] : etiquetasDe(porContacto.get(g.contacto) ?? [], abiertas.has(g.contacto), ahora, dia), ultimo: { texto: String(g.ultimo.texto).slice(0, 140), direccion: g.ultimo.direccion, created_at: g.ultimo.created_at }, cliente: g.telefono ? (nombres.get(g.telefono) ?? nombres.get(g.telefono.replace(/^56/, "")) ?? null) : null }));
  return NextResponse.json({ registrando, comprension, cerebro, seguimiento, seguimientoCurso, iaAgotada: await sinTokens(db, c.tenantId), dias: DIAS_CONSERVAR_CHATS, conversaciones, resumen });
}

// Enciende o apaga el guardado de conversaciones del negocio.
export async function PATCH(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const body = await req.json().catch(() => null);
  if (typeof body?.comprension === "boolean") {
    const u = await createAdminSupabase().from("agent_whatsapp_settings").update({ comprension: body.comprension }).eq("tenant_id", c.tenantId).select("tenant_id").maybeSingle();
    if (u.error) return falta(u.error) ? NextResponse.json({ error: "Falta aplicar la migración 188" }, { status: 409 }) : NextResponse.json({ error: "No se pudo guardar" }, { status: 500 });
    if (!u.data) return NextResponse.json({ error: "El agente de WhatsApp no está activado en este negocio" }, { status: 404 });
    return NextResponse.json({ comprension: body.comprension });
  }
  if (typeof body?.cerebro === "boolean") {
    const u = await createAdminSupabase().from("agent_whatsapp_settings").update({ cerebro: body.cerebro }).eq("tenant_id", c.tenantId).select("tenant_id").maybeSingle();
    if (u.error) return falta(u.error) ? NextResponse.json({ error: "Falta aplicar la migración 225" }, { status: 409 }) : NextResponse.json({ error: "No se pudo guardar" }, { status: 500 });
    if (!u.data) return NextResponse.json({ error: "El agente de WhatsApp no está activado en este negocio" }, { status: 404 });
    return NextResponse.json({ cerebro: body.cerebro });
  }
  if (typeof body?.seguimiento === "boolean") {
    const u = await createAdminSupabase().from("agent_whatsapp_settings").update({ seguimiento_reservas: body.seguimiento }).eq("tenant_id", c.tenantId).select("tenant_id").maybeSingle();
    if (u.error) return falta(u.error) ? NextResponse.json({ error: "Falta aplicar la migración 226" }, { status: 409 }) : NextResponse.json({ error: "No se pudo guardar" }, { status: 500 });
    if (!u.data) return NextResponse.json({ error: "El agente de WhatsApp no está activado en este negocio" }, { status: 404 });
    return NextResponse.json({ seguimiento: body.seguimiento });
  }
  if (typeof body?.seguimientoCurso === "boolean") {
    const u = await createAdminSupabase().from("agent_whatsapp_settings").update({ seguimiento_curso: body.seguimientoCurso }).eq("tenant_id", c.tenantId).select("tenant_id").maybeSingle();
    if (u.error) return falta(u.error) ? NextResponse.json({ error: "Falta aplicar la migración 227" }, { status: 409 }) : NextResponse.json({ error: "No se pudo guardar" }, { status: 500 });
    if (!u.data) return NextResponse.json({ error: "El agente de WhatsApp no está activado en este negocio" }, { status: 404 });
    return NextResponse.json({ seguimientoCurso: body.seguimientoCurso });
  }
  if (typeof body?.registrar !== "boolean") return NextResponse.json({ error: "Indica registrar: true o false" }, { status: 400 });
  const r = await createAdminSupabase().from("agent_whatsapp_settings").update({ registrar_chats: body.registrar }).eq("tenant_id", c.tenantId).select("tenant_id").maybeSingle();
  if (r.error) return falta(r.error) ? NextResponse.json({ error: "Falta aplicar la migración 020" }, { status: 409 }) : NextResponse.json({ error: "No se pudo guardar" }, { status: 500 });
  if (!r.data) return NextResponse.json({ error: "El agente de WhatsApp no está activado en este negocio" }, { status: 404 });
  olvidarFlagChats(c.tenantId);
  return NextResponse.json({ registrando: body.registrar });
}
