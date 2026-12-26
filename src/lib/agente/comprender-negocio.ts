// Paso "Entender antes" (preguntar antes de derivar), compartido por WhatsApp e Instagram.
import { MODELO_IA } from "@/lib/agente/ia-respuesta";
import { anotarTokens, sinTokens } from "@/lib/agente/tokens-negocio";
import { sistemaComprension, leerDecision, type Decision } from "@/lib/agente/comprension";
import { MARCA_MANUAL } from "@/lib/agente/chats-acceso";

export const crearComprension = (db: any) => async (tenantId: string, contactHash: string, texto: string): Promise<Decision | null> => {
        const llave = process.env.ANTHROPIC_API_KEY;
        if (!llave) return null;
        const aj = await db.from("agent_whatsapp_settings").select("comprension").eq("tenant_id", tenantId).maybeSingle();
        if (aj.error || aj.data?.comprension !== true) return null; // apagado o sin la migración 188
        if (await sinTokens(db, tenantId)) return null; // tope de tokens del negocio (migración 202)
        const [hilo, ctx, previo] = await Promise.all([
          db.from("agent_chats").select("direccion,texto").eq("tenant_id", tenantId).eq("contact_hash", contactHash).gte("created_at", new Date(Date.now() - 2 * 3600000).toISOString()).order("created_at", { ascending: false }).limit(10),
          db.from("agent_ai_context").select("contexto").eq("tenant_id", tenantId).maybeSingle(),
          db.from("agent_comprension").select("preguntas,updated_at").eq("tenant_id", tenantId).eq("contact_hash", contactHash).maybeSingle(),
        ]);
        const seguidas = previo.data && Date.now() - Date.parse(previo.data.updated_at) < 30 * 60000 ? Number(previo.data.preguntas) : 0;
        const lineas = ((hilo.data ?? []) as any[]).reverse().map((m) => `${m.direccion === "entrante" ? "CLIENTE" : "ASISTENTE"}: ${String(m.texto).replace(MARCA_MANUAL, "").replace(/[<>]/g, " ").slice(0, 300)}`);
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST", headers: { "x-api-key": llave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: MODELO_IA, max_tokens: 250, thinking: { type: "disabled" }, system: sistemaComprension(typeof ctx.data?.contexto === "string" ? ctx.data.contexto : ""), messages: [{ role: "user", content: `<conversacion>\n${lineas.join("\n")}\n</conversacion>\n<ultimo_mensaje>${texto.replace(/[<>]/g, " ").slice(0, 500)}</ultimo_mensaje>` }] }),
          signal: AbortSignal.timeout(6000),
        });
        if (!res.ok) return null;
        const j: any = await res.json().catch(() => null);
        await anotarTokens(db, tenantId, j);
        const d = leerDecision(j?.content?.find?.((b: any) => b?.type === "text")?.text, seguidas);
        await db.from("agent_comprension").upsert({ tenant_id: tenantId, contact_hash: contactHash, preguntas: d.tipo === "preguntar" ? seguidas + 1 : 0, updated_at: new Date().toISOString() }, { onConflict: "tenant_id,contact_hash" });
        return d;
};
