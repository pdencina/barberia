// Aviso al cliente que no asistió. Manda solo si el negocio tiene la política encendida; una vez por cita.
import { tokenDeNegocio } from "@/lib/agente/token-meta";
import { enviarPlantilla, enviarTexto, hashContactoWhatsApp, normalizarTelefonoWhatsApp } from "@/lib/agente/whatsapp-meta";
import { registrarChat } from "@/lib/agente/chats";
import { parseWallClock } from "@/lib/wallclock";
import { horaAmPm } from "@/lib/hora-ampm";
import { LIMITE_INASISTENCIAS, PLANTILLA_AVISO, PLANTILLA_BLOQUEO, textoInasistencia, politicaDesde, fichasDelContacto, contarInasistencias } from "@/lib/inasistencias";

export interface ResultadoAviso { estado: "enviado" | "manual" | "ya_enviado" | "sin_telefono"; numero: number; bloqueado: boolean; waUrl?: string }

export async function avisarInasistencia(db: any, tenantId: string, citaId: string, deps: { fetch?: typeof fetch; ahora?: number } = {}): Promise<ResultadoAviso | null> {
  const desde = await politicaDesde(db, tenantId);
  if (!desde) return null;
  const c = await db.from("appointments").select("start_time, client_id, client:clients!client_id(name, phone, email)").eq("tenant_id", tenantId).eq("id", citaId).maybeSingle();
  if (c.error || !c.data?.client) return null;
  const cliente: any = c.data.client;
  const ids = await fichasDelContacto(db, tenantId, cliente);
  const numero = await contarInasistencias(db, tenantId, ids.length ? ids : [c.data.client_id], desde);
  const bloqueado = numero >= LIMITE_INASISTENCIAS, base = { numero, bloqueado };
  const para = normalizarTelefonoWhatsApp(cliente.phone);
  if (!para) return { estado: "sin_telefono", ...base };
  // Se reclama la cita antes de enviar: marcar dos veces no manda dos mensajes.
  const marca = await db.from("appointments").update({ no_show_notice_at: new Date().toISOString() }).eq("tenant_id", tenantId).eq("id", citaId).is("no_show_notice_at", null).select("id").maybeSingle();
  if (!marca.data) return { estado: "ya_enviado", ...base };

  const t = await db.from("tenants").select("name").eq("id", tenantId).maybeSingle();
  const d = parseWallClock(c.data.start_time);
  const nombre = String(cliente.name ?? "").trim().split(/\s+/)[0] || "";
  const vars = [nombre ? nombre[0].toUpperCase() + nombre.slice(1).toLowerCase() : "cliente", t.data?.name || "el negocio",
    new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(d),
    horaAmPm(`${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`)];
  const texto = textoInasistencia(bloqueado, vars);
  const manual = async (): Promise<ResultadoAviso> => {
    await db.from("appointments").update({ no_show_notice_at: null }).eq("tenant_id", tenantId).eq("id", citaId);
    return { estado: "manual", ...base, waUrl: `https://wa.me/${para}?text=${encodeURIComponent(texto)}` };
  };
  try {
    const aj = await db.from("agent_whatsapp_settings").select("phone_number_id, enabled").eq("tenant_id", tenantId).maybeSingle();
    const sal = process.env.AGENTE_CONTACT_HASH_SALT ?? "";
    if (!aj.data?.enabled || !aj.data.phone_number_id || !sal) return await manual();
    const hash = hashContactoWhatsApp(sal, tenantId, para);
    if ((await db.from("agent_contact_optouts").select("id").eq("tenant_id", tenantId).eq("contact_hash", hash).maybeSingle()).data) return await manual();
    const envio = { fetch: ((u: any, o: any) => (deps.fetch ?? fetch)(u, o)) as any, token: await tokenDeNegocio(db, tenantId), version: process.env.WHATSAPP_API_VERSION ?? "", phone_number_id: String(aj.data.phone_number_id) };
    // Texto libre solo si el cliente escribió en las últimas 24 h (regla de Meta); si no, plantilla aprobada.
    const ult = await db.from("agent_chats").select("created_at").eq("tenant_id", tenantId).eq("contact_hash", hash).eq("direccion", "entrante").order("created_at", { ascending: false }).limit(1).maybeSingle();
    const abierta = !!ult.data && (deps.ahora ?? Date.now()) - Date.parse(ult.data.created_at) < 23.5 * 3600000;
    const r = abierta ? await enviarTexto({ para, texto }, envio)
      : await enviarPlantilla({ para, plantilla: bloqueado ? PLANTILLA_BLOQUEO : PLANTILLA_AVISO, idioma: "es", variables: vars }, envio);
    if (r.estado !== "aceptado") return await manual();
    await registrarChat(db, { tenantId, contactHash: hash, telefono: para, direccion: "saliente", tipo: "texto", texto });
    return { estado: "enviado", ...base };
  } catch { return await manual(); }
}
