// Interruptor, tope de tokens y contadores de «Oti inteligente» por negocio (migración 230). Sin la migración: apagado y sin errores.
import { mesChile, tokensDeRespuesta } from "@/lib/agente/tokens-negocio";
import { sinContacto } from "./tapar";

export const TOPE_OTI = 5_000_000; // ≈ USD 0,6 al mes en el peor caso con Haiku 5.5
export interface ConfigOti { disponible: boolean; activa: boolean; tope: number; migracionPendiente: boolean }

export async function leerConfig(db: any, tenantId: string): Promise<ConfigOti> {
  const r = await db.from("oti_config").select("disponible, ia_activa, limite_tokens_mes").eq("tenant_id", tenantId).maybeSingle();
  if (r.error) return { disponible: false, activa: false, tope: TOPE_OTI, migracionPendiente: true };
  const disponible = r.data?.disponible === true;
  return { disponible, activa: disponible && r.data?.ia_activa === true, tope: typeof r.data?.limite_tokens_mes === "number" ? r.data.limite_tokens_mes : TOPE_OTI, migracionPendiente: false };
}

export interface UsoOti { preguntas: number; noEntendidas: number; tokens: number }
/** null = no se pudo leer: quien llama no debe gastar. */
export async function usoDelMes(db: any, tenantId: string, ahora = Date.now()): Promise<UsoOti | null> {
  const r = await db.from("oti_uso").select("preguntas, no_entendidas, tokens_entrada, tokens_salida").eq("tenant_id", tenantId).eq("mes", mesChile(ahora)).maybeSingle();
  if (r.error) return null;
  return { preguntas: Number(r.data?.preguntas) || 0, noEntendidas: Number(r.data?.no_entendidas) || 0, tokens: (Number(r.data?.tokens_entrada) || 0) + (Number(r.data?.tokens_salida) || 0) };
}

async function sumar(db: any, tenantId: string, x: { preguntas?: number; noEntendidas?: number; entrada?: number; salida?: number }) {
  try {
    const r = await db.rpc("sumar_uso_oti", { p_tenant: tenantId, p_mes: mesChile(), p_preguntas: x.preguntas || 0, p_no_entendidas: x.noEntendidas || 0, p_entrada: x.entrada || 0, p_salida: x.salida || 0 });
    if (r?.error) console.error("[oti ia] uso:", r.error.message);
  } catch (e) { console.error("[oti ia] uso:", e); }
}
export const anotarPregunta = (db: any, tenantId: string) => sumar(db, tenantId, { preguntas: 1 });
export async function anotarTokensOti(db: any, tenantId: string, respuesta: unknown) {
  const t = tokensDeRespuesta(respuesta);
  if (t) await sumar(db, tenantId, t);
}

export async function anotarNoEntendida(db: any, p: { tenantId: string | null; rol: string; texto: unknown; pagina?: unknown }) {
  const texto = sinContacto(String(p.texto ?? "")).replace(/\s+/g, " ").trim().slice(0, 300);
  if (texto.length < 3) return;
  const tenantId = p.tenantId && p.tenantId !== "ALL" ? p.tenantId : null;
  try { await db.from("oti_sin_respuesta").insert({ tenant_id: tenantId, rol: p.rol, texto, pagina: String(p.pagina ?? "").slice(0, 80) || null }); } catch { /* sin la tabla no se guarda */ }
  if (tenantId) await sumar(db, tenantId, { noEntendidas: 1 });
}
