// IA del agente (clasifica la pregunta del cliente contra el contexto que escribió el administrador). Compartida por WhatsApp e Instagram.
import { ahoraChile } from "@/lib/agente/disponibilidad";
import { contextoDelCurso, REGLA_CURSO } from "@/lib/agente/curso";
import { responderConIA, TOPE_IA_POR_DEFECTO, MODELO_IA } from "@/lib/agente/ia-respuesta";
import { anotarTokens, sinTokens } from "@/lib/agente/tokens-negocio";
import { armarSistema, cacheActivo, leerUso, lineaUso, lineaError } from "@/lib/agente/ia-cache";
import { leerTema, guardarTema } from "@/lib/agente/tema";
import { esMarcaPausa } from "@/lib/agente/pausa";
import type { DatosFaq } from "@/lib/agente/faq-fija";
import { contextoConHorarios } from "@/lib/agente/horarios-equipo";

export const crearIaNegocio = (db: any) => async (tenantId: string, texto: string, datosNegocio: DatosFaq | null, contactHash?: string, opciones?: { soloCurso?: boolean }): Promise<string | null> => {
        const soloCurso = opciones?.soloCurso === true;
        const llave = process.env.ANTHROPIC_API_KEY;
        if (!llave) return null;
        const c = await db.from("agent_ai_context").select("contexto,ia_activa,limite_mensual").eq("tenant_id", tenantId).maybeSingle();
        if (c.error || !c.data || c.data.ia_activa !== true || typeof c.data.contexto !== "string") return null;
        const mes = ahoraChile(Date.now()).fecha.slice(0, 7);
        const [anio, nmes] = mes.split("-").map(Number);
        const mesSiguiente = nmes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(nmes + 1).padStart(2, "0")}-01`; // "-31" no existe en meses de 30 días y la consulta falla
        const usados = await db.from("agent_whatsapp_indicadores").select("total").eq("tenant_id", tenantId).eq("campo", "respuestas_ia").gte("dia", `${mes}-01`).lt("dia", mesSiguiente);
        if (usados.error) return null;
        const total = (usados.data ?? []).reduce((a: number, r: any) => a + Number(r.total || 0), 0);
        if (total >= (typeof c.data.limite_mensual === "number" ? c.data.limite_mensual : TOPE_IA_POR_DEFECTO)) return null;
        if (await sinTokens(db, tenantId)) return null; // tope de tokens del negocio (≈ USD 1/mes, migración 202)
        const temaPrevio = contactHash && !soloCurso ? await leerTema(db, tenantId, contactHash, Date.now()) : [];
        let temaNuevo: number[] = [];
        // Últimos mensajes de esta conversación (de ambos lados, últimas 12 h) para que entienda seguimientos y no se repita.
        let historial: { rol: "cliente" | "agente" | "equipo"; texto: string }[] = [];
        if (contactHash) {
          try {
            const h = await db.from("agent_chats").select("direccion,texto,created_at").eq("tenant_id", tenantId).eq("contact_hash", contactHash).gte("created_at", new Date(Date.now() - 12 * 3600000).toISOString()).order("created_at", { ascending: false }).limit(10);
            const filas = ((h.error ? [] : h.data) ?? []) as { direccion: string; texto: string }[];
            if (filas[0]?.direccion === "entrante" && filas[0].texto === texto) filas.shift(); // el mensaje actual ya quedó guardado
            historial = filas.reverse().filter((m) => typeof m.texto === "string" && !esMarcaPausa(m.texto) && m.texto !== "[cerrado]" && !/^\[[a-z]+(?::\d+)?\]$/.test(m.texto))
              .map((m) => m.direccion === "entrante" ? { rol: "cliente" as const, texto: m.texto } : m.texto.startsWith("[manual] ") ? { rol: "equipo" as const, texto: m.texto.slice(9) } : { rol: "agente" as const, texto: m.texto });
          } catch { historial = []; }
        }
        const r = await responderConIA(texto, { historial, contexto: soloCurso ? contextoDelCurso(c.data.contexto) : await contextoConHorarios(db, tenantId, c.data.contexto), ...(soloCurso ? { reglaExtra: REGLA_CURSO } : {}), nombreNegocio: datosNegocio?.negocio.nombre ?? null, guiada: soloCurso || process.env.AGENTE_IA_GUIADA !== "0", ...(soloCurso ? { redactar: true } : {}), tema: temaPrevio, onTema: (ids) => { temaNuevo = ids; } }, {
          llamar: async ({ modelo, sistema, sistemaBase, sistemaExtra, usuario, maxTokens, etapa }) => {
            // Con AGENTE_IA_CACHE=1 el contexto del negocio se marca cacheable; apagado = idéntico a antes.
            const sys = sistemaBase !== undefined ? armarSistema(sistemaBase, sistemaExtra ?? "", cacheActivo()) : sistema;
            // Si el modelo elegido falla (rechazo o demora), se reintenta una vez con el modelo rápido: mejor una respuesta correcta que derivar a una persona.
            const modelos = [modelo || MODELO_IA, ...((modelo || MODELO_IA) !== MODELO_IA ? [MODELO_IA] : [])];
            let j: any = null;
            for (const m of modelos) {
              try {
                const res = await fetch("https://api.anthropic.com/v1/messages", {
                  method: "POST", headers: { "x-api-key": llave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
                  body: JSON.stringify({ model: m, max_tokens: maxTokens, thinking: { type: m === "claude-sonnet-5-5" ? "between_tools" : "disabled" }, system: sys, messages: [{ role: "user", content: usuario }] }),
                  signal: AbortSignal.timeout(modelos.length > 1 && m === modelos[0] ? 15000 : 25000),
                });
                if (!res.ok) {
                  // Siempre se anota qué rechazó Anthropic (sin texto del cliente) para poder diagnosticar.
                  console.info(lineaError(etapa ?? "ia", res.status, await res.text().catch(() => "")), `modelo=${m}`);
                  continue;
                }
                j = await res.json().catch(() => null);
                if (j) break;
              } catch (e) { console.info(`ia ${etapa ?? ""} modelo=${m} falló: ${(e as Error)?.name ?? "error"}`); }
            }
            if (!j) return null;
            await anotarTokens(db, tenantId, j);
            if (process.env.AGENTE_IA_USO_LOG === "1") { const u = leerUso(j); if (u) console.info(lineaUso(etapa ?? "ia", u)); }
            const t = j?.content?.find?.((b: any) => b?.type === "text")?.text;
            return typeof t === "string" ? t : null;
          },
        });
        if (r !== null && !soloCurso && contactHash && temaNuevo.length > 0) await guardarTema(db, tenantId, contactHash, temaNuevo, Date.now());
        if (r !== null) await db.rpc("agent_whatsapp_contar", { p_tenant: tenantId, p_dia: ahoraChile(Date.now()).fecha, p_campo: "respuestas_ia" });
        return r;
};
