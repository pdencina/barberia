import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/accounting";
import { contextoConHorarios } from "@/lib/agente/horarios-equipo";
import { contextoChats, VENTANA_RESPUESTA_MS } from "@/lib/agente/chats-acceso";
import { MODELO_IA } from "@/lib/agente/ia-respuesta";
import { ahoraChile } from "@/lib/agente/disponibilidad";
import { ORDEN_SABER_CHAT } from "@/lib/agente/consultas";
import { armarTranscripcion, sistemaAnalisis, sistemaPreguntas, leerAnalisis, leerPreguntas, clavesValidas, type MensajeChat, type Pendiente, pendientesValidos, sistemaSolucionar, leerSoluciones, reglaDeVigencia, sistemaRedactarUno, leerMensaje, SISTEMA_APRENDER_UNA, leerAprendizaje, resueltas, resueltasEnAgenda, paresRespondidos, leerFrases, type Guardada } from "@/lib/agente/aprender";

// Solo administración. La IA se llama únicamente cuando el dueño toca un botón; nada se le envía a clientes.
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const error = (m: string, status: number) => NextResponse.json({ error: m }, { status });

/** Estado actual de las horas (de hoy en adelante) de cada contacto, por los últimos 8 dígitos de su teléfono. Si falla, se analiza sin esto. */
async function agendaPorContacto(db: any, tenantId: string, hoy: string, filas: { contact_hash: string; telefono: string | null }[]): Promise<Map<string, string>> {
  const r = new Map<string, string>();
  try {
    const citas = await fetchAllRows<any>(() => db.from("appointments").select("id,start_time,status,client:clients(phone),barber:profiles!barber_id(name)").eq("tenant_id", tenantId).gte("start_time", hoy));
    const por = new Map<string, string[]>();
    const uno = (x: any) => (Array.isArray(x) ? x[0] : x);
    for (const a of citas.sort((x, y) => String(x.start_time).localeCompare(String(y.start_time)))) {
      const tel = String(uno(a.client)?.phone ?? "").replace(/\D/g, "").slice(-8);
      if (tel.length === 8) (por.get(tel) ?? por.set(tel, []).get(tel)!).push(`${String(a.start_time).slice(0, 16).replace("T", " ")} con ${uno(a.barber)?.name ?? "?"} (${ESTADOS[a.status] ?? a.status})`);
    }
    for (const f of filas) { const l = f.telefono ? por.get(f.telefono.replace(/\D/g, "").slice(-8)) : null; if (l) r.set(f.contact_hash, l.slice(0, 4).join("; ")); }
  } catch { return new Map(); }
  return r;
}
const ESTADOS: Record<string, string> = { scheduled: "agendada", confirmed: "confirmada", completed: "ya atendida", cancelled: "cancelada", no_show: "no asistió", in_progress: "en atención" };

/** Borradores para escribirles a quienes siguen esperando. No envía nada: lo hace el dueño desde la pantalla. */
async function solucionar(db: any, tenantId: string, pendientes: Pendiente[]) {
  if (!pendientes.length) return error("No hay personas pendientes", 400);
  const llave = process.env.ANTHROPIC_API_KEY;
  if (!llave) return error("La revisión con IA no está configurada", 409);
  const r = await db.from("agent_chats").select("contact_hash,telefono,direccion,tipo,texto,created_at").eq("tenant_id", tenantId).in("contact_hash", pendientes.map((p) => p.contacto)).order("created_at", { ascending: false }).limit(600);
  if (r.error || !r.data?.length) return error("No se pudieron leer las conversaciones", 500);
  const filas = r.data as (MensajeChat & { telefono: string | null })[];
  const agenda = await agendaPorContacto(db, tenantId, ahoraChile(Date.now()).fecha, filas);
  const falta = new Map(pendientes.map((p) => [p.contacto, p.falta]));
  const notas = new Map(pendientes.map((p) => [p.contacto, `${agenda.get(p.contacto) ?? "sin horas de hoy en adelante"}\nPENDIENTE: ${falta.get(p.contacto)}`]));
  const t = armarTranscripcion(filas, undefined, notas);
  const ctx = await db.from("agent_ai_context").select("contexto").eq("tenant_id", tenantId).maybeSingle();
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "x-api-key": llave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODELO_IA, max_tokens: 3000, thinking: { type: "disabled" }, system: `${reglaDeVigencia(ahoraTexto())}\n\n${sistemaSolucionar(await contextoConHorarios(db, tenantId, typeof ctx.data?.contexto === "string" ? ctx.data.contexto : ""))}`, messages: [{ role: "user", content: `<conversaciones>\n${t.texto}</conversaciones>` }] }),
      signal: AbortSignal.timeout(50000),
    });
    const j: any = res.ok ? await res.json().catch(() => null) : null;
    const borradores = leerSoluciones(j?.content?.find?.((b: any) => b?.type === "text")?.text, t.contactos, pendientes);
    if (!borradores) return error("No se pudieron redactar los mensajes. Intenta de nuevo.", 502);
    // WhatsApp solo deja escribir libremente dentro de las 24 h desde el último mensaje del cliente.
    return NextResponse.json({ borradores: borradores.map((b) => {
      const ult = filas.find((f) => f.contact_hash === b.contacto && f.direccion === "entrante");
      return { ...b, abierta: !!ult && Date.now() - Date.parse(ult.created_at) < VENTANA_RESPUESTA_MS, telefono: filas.find((f) => f.contact_hash === b.contacto && f.telefono)?.telefono ?? null };
    }) });
  } catch { return error("La IA tardó demasiado o falló. Intenta de nuevo.", 502); }
}

const ahoraTexto = () => { const a = ahoraChile(Date.now()); return `${a.fecha} ${String(Math.floor(a.minutos / 60)).padStart(2, "0")}:${String(a.minutos % 60).padStart(2, "0")}`; };

/** Horas creadas o modificadas desde `desde`, con el teléfono del cliente. Si falla, no se da nada por resuelto. */
async function cambiosDeCitas(db: any, tenantId: string, desde: string) {
  try {
    const r = await fetchAllRows<any>(() => db.from("appointments").select("id,updated_at,client:clients(phone)").eq("tenant_id", tenantId).gte("updated_at", desde));
    return r.map((a) => ({ telefono: String((Array.isArray(a.client) ? a.client[0] : a.client)?.phone ?? ""), cuando: String(a.updated_at) }));
  } catch { return []; }
}

async function pedirIA(llave: string, system: string, content: string): Promise<string | null> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": llave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODELO_IA, max_tokens: 800, thinking: { type: "disabled" }, system, messages: [{ role: "user", content }] }),
    signal: AbortSignal.timeout(30000),
  });
  const j: any = res.ok ? await res.json().catch(() => null) : null;
  return j?.content?.find?.((b: any) => b?.type === "text")?.text ?? null;
}

/** «Analizar y redactar» (mensaje para ese cliente) y «Aprender de esta respuesta» (propuesta que el dueño confirma). No envía ni guarda. */
async function desdeRespuesta(db: any, tenantId: string, accion: "redactar" | "proponer", body: any) {
  const llave = process.env.ANTHROPIC_API_KEY;
  if (!llave) return error("La revisión con IA no está configurada", 409);
  const limpio = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[<>]/g, " ").trim().slice(0, max) : "");
  const texto = limpio(body.texto, 1000), pendiente = limpio(body.falta, 500), contacto = String(body.contacto ?? "");
  if (!/^[a-f0-9]{16,128}$/.test(contacto)) return error("Conversación no válida", 400);
  if (accion === "proponer" && texto.length < 5) return error("Escribe primero la respuesta", 400);
  try {
    if (accion === "proponer") {
      const p = leerAprendizaje(await pedirIA(llave, SISTEMA_APRENDER_UNA, `<pendiente>${pendiente}</pendiente>\n<respuesta>${texto}</respuesta>`));
      return p ? NextResponse.json(p) : error("No se pudo preparar. Intenta de nuevo.", 502);
    }
    const r = await db.from("agent_chats").select("contact_hash,telefono,direccion,tipo,texto,created_at").eq("tenant_id", tenantId).eq("contact_hash", contacto).order("created_at", { ascending: false }).limit(40);
    if (r.error || !r.data?.length) return error("No se pudo leer la conversación", 500);
    const agenda = await agendaPorContacto(db, tenantId, ahoraChile(Date.now()).fecha, r.data);
    const t = armarTranscripcion(r.data, undefined, new Map([[contacto, `${agenda.get(contacto) ?? "sin horas de hoy en adelante"}\nPENDIENTE: ${pendiente}`]]));
    const ctx = await db.from("agent_ai_context").select("contexto").eq("tenant_id", tenantId).maybeSingle();
    const mensaje = leerMensaje(await pedirIA(llave, `${reglaDeVigencia(ahoraTexto())}\n\n${sistemaRedactarUno(await contextoConHorarios(db, tenantId, typeof ctx.data?.contexto === "string" ? ctx.data.contexto : ""))}`, `<conversaciones>\n${t.texto}</conversaciones>\n<idea>${texto}</idea>`));
    return mensaje ? NextResponse.json({ mensaje }) : error("No se pudo redactar. Intenta de nuevo.", 502);
  } catch { return error("La IA tardó demasiado o falló. Intenta de nuevo.", 502); }
}

export async function POST(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const body = await req.json().catch(() => null);
  const accion = body?.accion;
  const db = createAdminSupabase();

  if (accion === "guardar") {
    const titulo = typeof body.tema === "string" ? body.tema.trim().slice(0, 120) : "";
    const respuesta = typeof body.respuesta === "string" ? body.respuesta.trim() : "";
    const claves = clavesValidas(body.claves);
    if (!titulo) return error("Falta el tema", 400);
    if (respuesta.length < 5 || respuesta.length > 700) return error("La respuesta debe tener entre 5 y 700 caracteres", 400);
    if (!claves.length) return error("Escribe al menos una frase de 2 a 6 palabras que diría el cliente (por ejemplo: «estacionamiento para motos»)", 400);
    const r = await db.from("agent_faq_custom").insert({ tenant_id: c.tenantId, titulo, claves, respuesta, activo: true, orden: ORDEN_SABER_CHAT });
    if (r.error) return error("No se pudo guardar", 500);
    return NextResponse.json({ ok: true, claves });
  }
  if (accion === "sumar_frases") {
    const nuevas = clavesValidas(body.claves);
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || !nuevas.length) return error("Frases no válidas", 400);
    const g = await db.from("agent_faq_custom").select("claves").eq("tenant_id", c.tenantId).eq("id", body.id).maybeSingle();
    if (g.error || !g.data) return error("No encuentro esa respuesta", 404);
    const claves = Array.from(new Set([...(Array.isArray(g.data.claves) ? g.data.claves : []), ...nuevas])).slice(0, 20);
    const r = await db.from("agent_faq_custom").update({ claves }).eq("tenant_id", c.tenantId).eq("id", body.id);
    return r.error ? error("No se pudo guardar", 500) : NextResponse.json({ ok: true });
  }
  if (accion === "redactar" || accion === "proponer") return desdeRespuesta(db, c.tenantId, accion, body);
  if (accion === "solucionar") return solucionar(db, c.tenantId, pendientesValidos(body.pendientes));
  if (accion !== "analizar" && accion !== "preguntas") return error("Acción no válida", 400);

  const llave = process.env.ANTHROPIC_API_KEY;
  if (!llave) return error("La revisión con IA no está configurada", 409);
  const ahora = Date.now(), hoy = ahoraChile(ahora).fecha;
  const desde = new Date(ahora - (accion === "analizar" ? 30 : 14 * 24) * 3600000).toISOString();
  let filas: (MensajeChat & { telefono: string | null })[];
  try { filas = await fetchAllRows<MensajeChat & { telefono: string | null }>(() => db.from("agent_chats").select("contact_hash,telefono,direccion,tipo,texto,created_at").eq("tenant_id", c.tenantId).gte("created_at", desde)); }
  catch { return error("No se pudieron leer las conversaciones", 500); }
  const admins = await db.from("agent_admin_contacts").select("telefono").eq("tenant_id", c.tenantId);
  const duenos = new Set(((admins.data ?? []) as any[]).map((x) => String(x.telefono)));
  const delDueno = new Set(filas.filter((m) => m.telefono && duenos.has(m.telefono)).map((m) => m.contact_hash));
  const agenda = accion === "analizar" ? await agendaPorContacto(db, c.tenantId, hoy, filas) : new Map<string, string>();
  const t = armarTranscripcion(filas.filter((m) => !delDueno.has(m.contact_hash) && (accion !== "analizar" || ahoraChile(Date.parse(m.created_at)).fecha === hoy)), undefined, agenda);
  if (!t.contactos.length) return error(accion === "analizar" ? "Hoy no hay respuestas de clientes para analizar" : "No hay conversaciones recientes para aprender", 404);
  const ctx = await db.from("agent_ai_context").select("contexto").eq("tenant_id", c.tenantId).maybeSingle();
  const contexto = await contextoConHorarios(db, c.tenantId, typeof ctx.data?.contexto === "string" ? ctx.data.contexto : "");
  let sistema = sistemaAnalisis(contexto), respondidas = "";
  let guardadas: Guardada[] = [];
  if (accion === "preguntas") {
    const faq = await db.from("agent_faq_custom").select("id,titulo,claves").eq("tenant_id", c.tenantId).eq("activo", true).limit(40);
    guardadas = ((faq.data ?? []) as any[]).map((x) => ({ id: String(x.id), titulo: String(x.titulo), claves: Array.isArray(x.claves) ? x.claves.map(String) : [] }));
    sistema = sistemaPreguntas(contexto, guardadas.map((g) => g.titulo));
    const pares = paresRespondidos(filas.filter((m) => !delDueno.has(m.contact_hash)));
    if (pares.length) respondidas = `<ya_respondidas_por_el_dueno>\n${pares.map((p) => `CLIENTE: ${p.pregunta}\nDUEÑO: ${p.respuesta}`).join("\n\n")}\n</ya_respondidas_por_el_dueno>\n`;
  }
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "x-api-key": llave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODELO_IA, max_tokens: 4000, thinking: { type: "disabled" }, system: sistema, messages: [{ role: "user", content: `${respondidas}<conversaciones>\n${t.texto}</conversaciones>` }] }),
      signal: AbortSignal.timeout(50000),
    });
    const j: any = res.ok ? await res.json().catch(() => null) : null;
    const salida = j?.content?.find?.((b: any) => b?.type === "text")?.text;
    const base = { revisadas: t.contactos.length, total: t.total };
    if (accion === "analizar") {
      const a = leerAnalisis(salida, t.contactos);
      if (!a) return error("No se pudo analizar ahora. Intenta de nuevo.", 502);
      // Lo que una persona ya respondió o cerró no se vuelve a mostrar (queda como material para «Aprender»).
      const listas = new Set([...Array.from(resueltas(filas)), ...Array.from(resueltasEnAgenda(filas, await cambiosDeCitas(db, c.tenantId, desde)))]), queda = (x: { contacto: string | null }) => !x.contacto || !listas.has(x.contacto);
      const ocultas = new Set([...a.fallas, ...a.pendientes].filter((x) => !queda(x)).map((x) => x.contacto)).size;
      return NextResponse.json({ ...base, ...a, fallas: a.fallas.filter(queda), pendientes: a.pendientes.filter(queda), ocultas });
    }
    const p = leerPreguntas(salida);
    return p ? NextResponse.json({ ...base, preguntas: p, frases: leerFrases(salida, guardadas) }) : error("No se pudieron armar las preguntas. Intenta de nuevo.", 502);
  } catch { return error("La IA tardó demasiado o falló. Intenta de nuevo.", 502); }
}
