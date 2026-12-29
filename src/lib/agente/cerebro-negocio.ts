// "Agente inteligente" con la base de datos y la IA reales. Lo usan WhatsApp, Instagram y la prueba del panel (que no envía ni guarda nada).
import { MODELO_IA, type TurnoReciente } from "@/lib/agente/ia-respuesta";
import { anotarTokens, sinTokens } from "@/lib/agente/tokens-negocio";
import { ahoraChile, hhmm } from "@/lib/agente/disponibilidad";
import { contextoConHorarios } from "@/lib/agente/horarios-equipo";
import { esMarcaPausa } from "@/lib/agente/pausa";
import { lineaError } from "@/lib/agente/ia-cache";
import { MARCA_MANUAL } from "@/lib/agente/chats-acceso";
import { pensar, type CitaPropia, type ResultadoCerebro } from "@/lib/agente/cerebro";
import { cerrarCaso, soloLoCierraUnaPersona, type CasoAbierto } from "@/lib/agente/caso-resuelto";
import type { DatosFaq } from "@/lib/agente/faq-fija";

/** ¿El negocio lo encendió? Sin la migración 225: apagado. */
export async function cerebroActivo(db: any, tenantId: string): Promise<boolean> {
  const r = await db.from("agent_whatsapp_settings").select("cerebro").eq("tenant_id", tenantId).maybeSingle();
  return !r.error && r.data?.cerebro === true;
}

async function llamarModelo(db: any, tenantId: string, llave: string, a: { sistema: string; usuario: string }): Promise<string | null> {
  const limite = Date.now() + 18000;
  const pedir = async (extra: Record<string, unknown>) => fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": llave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODELO_IA, max_tokens: 2500, ...extra, system: [{ type: "text", text: a.sistema, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: a.usuario }] }),
    signal: AbortSignal.timeout(Math.max(1000, limite - Date.now())),
  });
  let res = await pedir({ thinking: { type: "adaptive" }, output_config: { effort: "medium" } });
  // Si el modelo configurado no acepta pensar antes de responder, se usa como el resto del agente.
  if (res.status === 400) { console.info(lineaError("cerebro", 400, await res.text().catch(() => ""))); res = await pedir({ thinking: { type: "disabled" } }); }
  // Falla pasajera (saturado o error de un momento): un segundo intento antes de rendirse.
  if ((res.status === 429 || res.status >= 500) && limite - Date.now() > 6000) { await new Promise((r) => setTimeout(r, 700)); res = await pedir({ thinking: { type: "adaptive" }, output_config: { effort: "low" } }); }
  if (!res.ok) { console.info(lineaError("cerebro", res.status, await res.text().catch(() => ""))); return null; }
  const j: any = await res.json().catch(() => null);
  await anotarTokens(db, tenantId, j);
  if (j?.stop_reason === "refusal" || j?.stop_reason === "max_tokens") return null;
  const t = j?.content?.find?.((b: any) => b?.type === "text")?.text;
  return typeof t === "string" ? t : null;
}

export interface PedidoCerebro { tenantId: string; contactHash: string | null; texto: string; datos: DatosFaq | null; citas: () => Promise<CitaPropia[] | null>; /** Solo la prueba del panel: conversación escrita a mano; no lee ni guarda nada del cliente. */ prueba?: TurnoReciente[] }
export async function consultarCerebro(db: any, p: PedidoCerebro): Promise<ResultadoCerebro | "sin_cupo" | null> {
  const llave = process.env.ANTHROPIC_API_KEY;
  if (!llave) return null;
  const { tenantId, contactHash } = p;
  const c = await db.from("agent_ai_context").select("contexto,ia_activa").eq("tenant_id", tenantId).maybeSingle();
  if (c.error || c.data?.ia_activa !== true || typeof c.data.contexto !== "string") return null;
  if (await sinTokens(db, tenantId)) return "sin_cupo";
  let historial: TurnoReciente[] = p.prueba ?? [], preguntadas = 0, caso: CasoAbierto | null = null;
  if (!p.prueba && contactHash) {
    const [h, previo, abierto] = await Promise.all([
      db.from("agent_chats").select("direccion,texto").eq("tenant_id", tenantId).eq("contact_hash", contactHash).gte("created_at", new Date(Date.now() - 24 * 3600000).toISOString()).order("created_at", { ascending: false }).limit(12),
      db.from("agent_comprension").select("preguntas,updated_at").eq("tenant_id", tenantId).eq("contact_hash", contactHash).maybeSingle(),
      db.from("agent_consultas").select("id,contact_hash,telefono,pregunta,tipo,created_at").eq("tenant_id", tenantId).eq("contact_hash", contactHash).gte("created_at", new Date(Date.now() - 48 * 3600000).toISOString()).limit(1).maybeSingle(),
    ]);
    caso = abierto.error ? null : abierto.data ?? null;
    const filas = ((h.error ? [] : h.data) ?? []) as { direccion: string; texto: string }[];
    while (filas[0]?.direccion === "entrante" && p.texto.includes(filas[0].texto)) filas.shift(); // el mensaje actual (o sus partes, si escribió varios seguidos) ya quedó guardado
    historial = filas.reverse().filter((m) => typeof m.texto === "string" && !esMarcaPausa(m.texto) && m.texto !== "[cerrado]" && !/^\[[a-z]+(?::\d+)?\]$/.test(m.texto))
      .map((m) => m.direccion === "entrante" ? { rol: "cliente" as const, texto: m.texto } : m.texto.startsWith(MARCA_MANUAL) ? { rol: "equipo" as const, texto: m.texto.slice(MARCA_MANUAL.length) } : { rol: "agente" as const, texto: m.texto });
    if (previo.data && Date.now() - Date.parse(previo.data.updated_at) < 30 * 60000) preguntadas = Number(previo.data.preguntas) || 0;
  }
  const ahora = ahoraChile(Date.now());
  const [contexto, citas, t] = await Promise.all([contextoConHorarios(db, tenantId, c.data.contexto), p.citas().catch(() => null), db.from("agent_ai_context").select("tono").eq("tenant_id", tenantId).maybeSingle()]);
  const tono = t?.data?.tono === "formal" ? "formal" as const : "cercano" as const; // sin la migración 231: cercano, como siempre
  const r = await pensar({ texto: p.texto, contexto, datos: p.datos, hoy: ahora.fecha, hora: hhmm(ahora.minutos), citas, historial, preguntadas, tono, pendiente: caso?.pregunta ?? null }, (a) => llamarModelo(db, tenantId, llave, a));
  if (r && !p.prueba && contactHash) {
    // La IA ya contestó lo que esperaba al equipo: el caso se cierra solo (nunca lo de dinero, reclamos o imágenes).
    if (r.tipo === "responder" && r.resuelvePendiente && caso && !soloLoCierraUnaPersona(caso)) { try { await cerrarCaso(db, tenantId, caso); } catch { /* sigue abierto */ } }
    await db.from("agent_comprension").upsert({ tenant_id: tenantId, contact_hash: contactHash, preguntas: r.tipo === "preguntar" ? preguntadas + 1 : 0, updated_at: new Date().toISOString() }, { onConflict: "tenant_id,contact_hash" });
    if (r.tipo === "responder" || r.tipo === "preguntar") await db.rpc("agent_whatsapp_contar", { p_tenant: tenantId, p_dia: ahora.fecha, p_campo: "respuestas_ia" });
  }
  return r;
}
