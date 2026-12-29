import { negocioConArchivos } from "@/lib/agente/archivos";
import { clasificar, publicidadPorTelefono } from "@/lib/agente/bandeja";
import { fichaDelContacto } from "@/lib/agente/ficha";
import { esMarcaPausa, MARCA_PAUSA } from "@/lib/agente/pausa";
import { createHash } from "node:crypto";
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

const cursoDe = (negocio: any) => negocioConArchivos(`https://www.re-booking.cl/b/${negocio.data?.slug ?? ""}`);

// Tareas de limpieza que no hace falta repetir en cada refresco de la pantalla (memoria de esta instancia).
const ultimaVez = new Map<string, number>();
function toca(clave: string, cadaMs: number): boolean {
  const ahora = Date.now(); if (ahora - (ultimaVez.get(clave) ?? 0) < cadaMs) return false;
  if (ultimaVez.size > 500) ultimaVez.clear();
  ultimaVez.set(clave, ahora); return true;
}

function conVersion(salida: object, conocida: string | null): NextResponse {
  const version = createHash("sha1").update(JSON.stringify(salida)).digest("hex");
  return NextResponse.json(conocida === version ? { igual: true, version } : { ...salida, version });
}

export async function GET(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const db = createAdminSupabase();
  const contacto = req.nextUrl.searchParams.get("contacto");
  const conocida = req.nextUrl.searchParams.get("v");
  if (contacto) return conversacion(db, c.tenantId, contacto, req.nextUrl.searchParams.get("solo") === "1", conocida);
  // Todo lo que no depende de otra respuesta se pide junto: cada espera en fila cuesta un viaje completo a la base.
  const ahora = Date.now(), dia = ahoraChile(ahora).fecha;
  const ajuste = (columna: string) => db.from("agent_whatsapp_settings").select(columna).eq("tenant_id", c.tenantId).maybeSingle() as unknown as Promise<any>;
  // La base entrega hasta 1.000 filas por consulta: lo reciente se refresca solo y lo anterior se trae cuando se pide o se busca.
  const POR_PARTE = 1000, partes = req.nextUrl.searchParams.get("todo") === "1" ? 6 : 1;
  const leer = async (columnas: string) => {
    const filas: any[] = [];
    for (let i = 0; i < partes; i++) {
      const p: any = await db.from("agent_chats").select(columnas).eq("tenant_id", c.tenantId).order("created_at", { ascending: false }).order("id", { ascending: false }).range(i * POR_PARTE, (i + 1) * POR_PARTE - 1);
      if (p.error) return { data: null, error: p.error, hayMas: false };
      filas.push(...(p.data ?? []));
      if ((p.data ?? []).length < POR_PARTE) return { data: filas, error: null, hayMas: false };
    }
    return { data: filas, error: null, hayMas: true };
  };
  const leerChats = async (): Promise<any> => {
    const p: any = await leer("contact_hash,telefono,direccion,tipo,texto,created_at,canal,usuario");
    return p.error && falta(p.error) ? leer("contact_hash,telefono,direccion,tipo,texto,created_at") : p; // sin migración 210
  };
  // Los que ya se arreglaron en la agenda dejan de esperar. Después se leen los motivos, que ya no los incluyen.
  const motivosAlDia = async () => { if (toca(`cerrar:${c.tenantId}`, 60_000)) await cerrarResueltos(db, c.tenantId, ahora); return motivosAbiertos(db, c.tenantId, ahora); };
  const [, ajustes, comp, cer, seg, segCurso, negocio, r, motivos, admin, salud, pend, llegadas, iaAgotada] = await Promise.all([
    toca("purgar", 3600_000) ? purgarChats(db) : null,
    ajuste("registrar_chats"), ajuste("comprension"), ajuste("cerebro"), ajuste("seguimiento_reservas"), ajuste("seguimiento_curso"),
    db.from("tenants").select("slug").eq("id", c.tenantId).maybeSingle(),
    leerChats(), motivosAlDia(),
    db.from("agent_admin_contacts").select("telefono").eq("tenant_id", c.tenantId),
    saludDelDia(db, c.tenantId, ahora).catch(() => null), // la lista sale igual
    // Citas futuras con la confirmación enviada y sin respuesta (para «Re-disparar»), por número de cliente.
    db.from("agent_reminder_deliveries")
      .select("appointment_id,appointment:appointments!appointment_id!inner(status,start_time,client:clients!client_id(phone))")
      .eq("tenant_id", c.tenantId).eq("channel", "whatsapp").eq("purpose", PROPOSITO_RECORDATORIO_CITA).eq("status", "aceptado_proveedor")
      .eq("appointment.status", "scheduled").gte("appointment.start_time", paredSantiago(ahora)).limit(300),
    // Quién llegó por un anuncio de Meta. Si falta la migración 226, la lista sale igual sin esa marca.
    db.from("agent_ad_entradas").select("telefono,anuncio_id,titular,tipo,llegada").eq("tenant_id", c.tenantId).in("tipo", ["ad", "post"]).order("llegada", { ascending: false }).limit(1000),
    sinTokens(db, c.tenantId),
  ]);
  if (ajustes.error && falta(ajustes.error)) return NextResponse.json({ error: "Falta aplicar la migración 020" }, { status: 409 });
  const registrando = ajustes.data?.registrar_chats === true;
  const comprension = comp.error ? null : comp.data?.comprension === true; // null = falta la migración 188
  const cerebro = cer.error ? null : cer.data?.cerebro === true; // null = falta la migración 225
  const seguimiento = seg.error ? null : seg.data?.seguimiento_reservas === true; // null = falta la migración 226
  // Solo para el negocio que tiene curso cargado; null = no lo tiene, o falta la migración 227.
  const tieneCurso = cursoDe(negocio);
  const seguimientoCurso = segCurso.error || !tieneCurso ? null : segCurso.data?.seguimiento_curso === true;
  const hayMas = r.hayMas === true;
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
  const lista = Array.from(grupos.values());
  // Resumen de hoy y etiquetas por conversación. El número del dueño no cuenta.
  const duenos = new Set(((admin.data ?? []) as any[]).map((x) => String(x.telefono)));
  const abiertas = new Set(motivos.keys());
  const porContacto = new Map<string, MensajeResumen[]>();
  for (const m of (r.data ?? []) as MensajeResumen[]) { const l = porContacto.get(m.contact_hash); if (l) l.push(m); else porContacto.set(m.contact_hash, [m]); }
  const deClientes = ((r.data ?? []) as any[]).filter((m) => !duenos.has(String(grupos.get(m.contact_hash)?.telefono)));
  const resumen = { ...resumirDia(deClientes, abiertas, ahora, dia), salud };
  // Nombre del cliente, si el número coincide con uno de la ficha de clientes del negocio.
  const nombres = new Map<string, string>();
  const variantes = Array.from(new Set(lista.flatMap((g) => g.telefono ? [g.telefono, `+${g.telefono}`, formatPhoneCL(g.telefono), g.telefono.replace(/^56/, "")] : [])));
  // De a 200 números: una lista más larga no cabe en la dirección de la consulta.
  const trozos = Array.from({ length: Math.ceil(variantes.length / 200) }, (_, i) => variantes.slice(i * 200, (i + 1) * 200));
  for (const cl of await Promise.all(trozos.map((t) => db.from("clients").select("name,phone").eq("tenant_id", c.tenantId).in("phone", t).limit(1000)))) {
    for (const x of (cl.data ?? []) as any[]) { const d = String(x.phone ?? "").replace(/\D/g, ""); nombres.set(d, x.name); nombres.set(d.replace(/^56/, ""), x.name); }
  }
  // Por número de cliente: queda la cita más próxima.
  const porConfirmar = new Map<string, string>();
  for (const x of [...((pend.data ?? []) as any[])].sort((p, q) => String(q.appointment.start_time).localeCompare(String(p.appointment.start_time)))) {
    const tel = normalizarTelefonoWhatsApp(x.appointment?.client?.phone);
    if (tel) porConfirmar.set(tel, x.appointment_id); // queda la cita más próxima
  }
  const publicidad = publicidadPorTelefono((llegadas.data ?? []) as any[]);
  const conversaciones = lista.map((g) => ({ ...g, publicidad: g.telefono ? publicidad.get(String(g.telefono).replace(/\D/g, "")) ?? null : null, ...clasificar((porContacto.get(g.contacto) ?? []) as any, tieneCurso),
    espera: duenos.has(String(g.telefono)) ? null : esperaDe(porContacto.get(g.contacto) ?? [], motivos.get(g.contacto)),
    ultimoCliente: (porContacto.get(g.contacto) ?? []).find((m) => m.direccion === "entrante")?.created_at ?? null, pausado: pausados.has(g.contacto), porConfirmar: g.telefono ? (porConfirmar.get(g.telefono) ?? null) : null, etiquetas: duenos.has(String(g.telefono)) ? [] : etiquetasDe(porContacto.get(g.contacto) ?? [], abiertas.has(g.contacto), ahora, dia), ultimo: { texto: String(g.ultimo.texto).slice(0, 140), direccion: g.ultimo.direccion, created_at: g.ultimo.created_at }, cliente: g.telefono ? (nombres.get(g.telefono) ?? nombres.get(g.telefono.replace(/^56/, "")) ?? null) : null }));
  const salida = { registrando, comprension, cerebro, seguimiento, seguimientoCurso, iaAgotada, dias: DIAS_CONSERVAR_CHATS, conversaciones, resumen, hayMas, tieneCurso };
  // Si no cambió nada desde la última vez, la pantalla no tiene que bajar ni dibujar la lista otra vez.
  return conVersion(salida, conocida);
}

/** Una conversación. `solo`: únicamente los mensajes (para refrescarla mientras está abierta). */
async function conversacion(db: any, tenantId: string, contacto: string, solo: boolean, conocida: string | null): Promise<NextResponse> {
  if (!/^[a-f0-9]{16,128}$/.test(contacto)) return NextResponse.json({ error: "Conversación no válida" }, { status: 400 });
  const leer = async (): Promise<any> => {
    const pedir = (columnas: string) => db.from("agent_chats").select(columnas).eq("tenant_id", tenantId).eq("contact_hash", contacto).order("created_at", { ascending: false }).limit(300);
    const p = await pedir("id,direccion,tipo,texto,created_at,telefono,canal,usuario");
    return p.error && falta(p.error) ? pedir("id,direccion,tipo,texto,created_at,telefono") : p; // sin migración 210
  };
  const error = (e: any) => (falta(e) ? NextResponse.json({ error: "Falta aplicar la migración 020" }, { status: 409 }) : NextResponse.json({ error: "No se pudo leer" }, { status: 500 }));
  if (solo) { const r = await leer(); return r.error ? error(r.error) : conVersion({ mensajes: (r.data ?? []).reverse() }, conocida); }
  const [r, ajustes, guardadas, negocio] = await Promise.all([
    leer(),
    db.from("agent_whatsapp_settings").select("registrar_chats").eq("tenant_id", tenantId).maybeSingle(),
    db.from("agent_faq_custom").select("titulo,respuesta").eq("tenant_id", tenantId).eq("activo", true).order("orden", { ascending: true }).limit(60),
    db.from("tenants").select("slug").eq("id", tenantId).maybeSingle(),
  ]);
  if (r.error) return error(r.error);
  const filas = (r.data ?? []) as any[], tel = filas.find((m) => m.telefono)?.telefono ?? null;
  const ficha = tel ? await fichaDelContacto(db, tenantId, tel) : null;
  // Respuestas que el negocio ya tiene escritas, para contestar sin volver a redactarlas.
  const respuestas = ((guardadas.data ?? []) as any[]).map((x) => ({ titulo: String(x.titulo ?? "").trim(), respuesta: String(x.respuesta ?? "").trim() })).filter((x) => x.titulo && x.respuesta && x.respuesta.length <= 1000);
  const canal = filas.some((m) => m.canal === "instagram") ? "instagram" : "whatsapp", usuario = filas.find((m) => m.usuario)?.usuario ?? null;
  return NextResponse.json({ registrando: ajustes.data?.registrar_chats === true, dias: DIAS_CONSERVAR_CHATS, mensajes: filas.reverse(), ficha, respuestas, tieneCurso: cursoDe(negocio), canal, usuario });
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
