import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/accounting";
import { contextoChats } from "@/lib/agente/chats-acceso";
import { MODELO_IA } from "@/lib/agente/ia-respuesta";
import { ahoraChile } from "@/lib/agente/disponibilidad";
import { ORDEN_SABER_CHAT } from "@/lib/agente/consultas";
import { armarTranscripcion, sistemaAnalisis, sistemaPreguntas, leerAnalisis, leerPreguntas, clavesValidas, type MensajeChat } from "@/lib/agente/aprender";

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
  if (accion !== "analizar" && accion !== "preguntas") return error("Acción no válida", 400);

  const llave = process.env.ANTHROPIC_API_KEY;
  if (!llave) return error("La revisión con IA no está configurada", 409);
  const ahora = Date.now(), hoy = ahoraChile(ahora).fecha;
  const desde = new Date(ahora - (accion === "analizar" ? 30 : 72) * 3600000).toISOString();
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
  const contexto = typeof ctx.data?.contexto === "string" ? ctx.data.contexto : "";
  let sistema = sistemaAnalisis(contexto);
  if (accion === "preguntas") {
    const faq = await db.from("agent_faq_custom").select("titulo").eq("tenant_id", c.tenantId).eq("activo", true).limit(40);
    sistema = sistemaPreguntas(contexto, ((faq.data ?? []) as any[]).map((x) => String(x.titulo)));
  }
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "x-api-key": llave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODELO_IA, max_tokens: 3000, thinking: { type: "disabled" }, system: sistema, messages: [{ role: "user", content: `<conversaciones>\n${t.texto}</conversaciones>` }] }),
      signal: AbortSignal.timeout(50000),
    });
    const j: any = res.ok ? await res.json().catch(() => null) : null;
    const salida = j?.content?.find?.((b: any) => b?.type === "text")?.text;
    const base = { revisadas: t.contactos.length, total: t.total };
    if (accion === "analizar") { const a = leerAnalisis(salida, t.contactos); return a ? NextResponse.json({ ...base, ...a }) : error("No se pudo analizar ahora. Intenta de nuevo.", 502); }
    const p = leerPreguntas(salida);
    return p ? NextResponse.json({ ...base, preguntas: p }) : error("No se pudieron armar las preguntas. Intenta de nuevo.", 502);
  } catch { return error("La IA tardó demasiado o falló. Intenta de nuevo.", 502); }
}
