// Conexión con la base y la IA de «aprender por WhatsApp». Siempre filtrado por el negocio.
import { fetchAllRows } from "../accounting";
import { MODELO_IA } from "./ia-respuesta";
import { armarTranscripcion, sistemaPreguntas, leerPreguntas, paresRespondidos, SISTEMA_APRENDER_UNA, leerAprendizaje, type MensajeChat } from "./aprender";
import type { OperacionesAprender } from "./aprender-whatsapp";

async function pedirIA(system: string, content: string, maxTokens: number): Promise<string | null> {
  const llave = process.env.ANTHROPIC_API_KEY;
  if (!llave) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "x-api-key": llave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODELO_IA, max_tokens: maxTokens, thinking: { type: "disabled" }, system, messages: [{ role: "user", content }] }),
      signal: AbortSignal.timeout(25000),
    });
    const j: any = res.ok ? await res.json().catch(() => null) : null;
    return j?.content?.find?.((b: any) => b?.type === "text")?.text ?? null;
  } catch { return null; }
}

export function operacionesAprender(db: any, tenantId: string): OperacionesAprender {
  return {
    async generar() {
      const desde = new Date(Date.now() - 7 * 86400000).toISOString();
      const filas = await fetchAllRows<MensajeChat & { telefono: string | null }>(() => db.from("agent_chats").select("contact_hash,telefono,direccion,tipo,texto,created_at").eq("tenant_id", tenantId).gte("created_at", desde));
      const admins = await db.from("agent_admin_contacts").select("telefono").eq("tenant_id", tenantId);
      const duenos = new Set(((admins.data ?? []) as any[]).map((x) => String(x.telefono)));
      const clientes = filas.filter((m) => !(m.telefono && duenos.has(m.telefono)));
      const t = armarTranscripcion(clientes, 20000);
      if (!t.contactos.length) return [];
      const [faq, ctx] = await Promise.all([
        db.from("agent_faq_custom").select("titulo").eq("tenant_id", tenantId).eq("activo", true).limit(40),
        db.from("agent_ai_context").select("contexto").eq("tenant_id", tenantId).maybeSingle(),
      ]);
      const pares = paresRespondidos(clientes, 20);
      const previas = pares.length ? `<ya_respondidas_por_el_dueno>\n${pares.map((p) => `CLIENTE: ${p.pregunta}\nDUEÑO: ${p.respuesta}`).join("\n\n")}\n</ya_respondidas_por_el_dueno>\n` : "";
      const salida = await pedirIA(sistemaPreguntas(typeof ctx.data?.contexto === "string" ? ctx.data.contexto : "", ((faq.data ?? []) as any[]).map((x) => String(x.titulo))), `${previas}<conversaciones>\n${t.texto}</conversaciones>`, 2500);
      return leerPreguntas(salida)?.slice(0, 5) ?? null;
    },
    async pendientes() {
      const r = await db.from("agent_aprendizaje").select("numero,tema,ejemplo,pregunta,respuesta,claves").eq("tenant_id", tenantId).gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()).order("numero", { ascending: true }).limit(10);
      return r.error ? [] : ((r.data ?? []) as any[]).map((x) => ({ ...x, numero: Number(x.numero), claves: Array.isArray(x.claves) ? x.claves : [] }));
    },
    async crear(p) {
      const r = await db.from("agent_aprendizaje").insert(p.map((x) => ({ tenant_id: tenantId, tema: x.tema, ejemplo: x.ejemplo || null, pregunta: x.pregunta, respuesta: x.propuesta || null, claves: x.claves })));
      return !r.error;
    },
    async responder(numero, respuesta, claves) { await db.from("agent_aprendizaje").update({ respuesta, claves }).eq("tenant_id", tenantId).eq("numero", numero); },
    async clavesPara(item, respuesta) {
      return leerAprendizaje(await pedirIA(SISTEMA_APRENDER_UNA, `<pendiente>${item.pregunta} ${item.ejemplo ?? ""}</pendiente>\n<respuesta>${respuesta}</respuesta>`, 400))?.claves ?? [];
    },
    async guardarSaber(a) { return !(await db.from("agent_faq_custom").insert({ tenant_id: tenantId, titulo: a.titulo.slice(0, 120), claves: a.claves.slice(0, 20), respuesta: a.respuesta.slice(0, 700), activo: true, orden: a.orden })).error; },
    async borrar(numero) { await db.from("agent_aprendizaje").delete().eq("tenant_id", tenantId).eq("numero", numero); },
  };
}
