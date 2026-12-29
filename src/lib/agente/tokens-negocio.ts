// Tokens de IA por negocio y mes (migración 202). Cada negocio tiene su tope (por defecto 500.000 ≈ USD 1):
// al llegar, su IA se apaga hasta el mes siguiente y nunca consume la cuota de otro negocio.
import { leerUso } from "./ia-cache";
import { ahoraChile } from "./disponibilidad";

export const TOPE_TOKENS_POR_DEFECTO = 500_000;

export function mesChile(ahora = Date.now()): string { return ahoraChile(ahora).fecha.slice(0, 7); }

/** Tokens que cuentan para el tope: entrada (incluido caché) + salida. */
export function tokensDeRespuesta(j: unknown): { entrada: number; salida: number } | null {
  const u = leerUso(j);
  return u ? { entrada: u.entrada + u.lecturaCache + u.escrituraCache, salida: u.salida } : null;
}

export function topeAlcanzado(usados: number, tope: unknown): boolean {
  const t = typeof tope === "number" && Number.isFinite(tope) && tope >= 0 ? tope : TOPE_TOKENS_POR_DEFECTO;
  return usados >= t;
}

/** ¿Esta llamada fue la que pasó el tope? */
export const cruzoElTope = (usados: number, deEsta: number, tope: unknown): boolean => topeAlcanzado(usados, tope) && !topeAlcanzado(usados - deEsta, tope);

/** Tokens del mes. null = falta la migración 202 (no se corta nada, como antes). */
export async function tokensDelMes(db: any, tenantId: string, ahora = Date.now()): Promise<number | null> {
  const r = await db.from("agent_ia_tokens").select("tokens_entrada,tokens_salida").eq("tenant_id", tenantId).eq("mes", mesChile(ahora)).maybeSingle();
  if (r.error) return null;
  return r.data ? Number(r.data.tokens_entrada) + Number(r.data.tokens_salida) : 0;
}

/** ¿Este negocio ya gastó su tope del mes? Sin la migración 202 responde false. */
export async function sinTokens(db: any, tenantId: string, ahora = Date.now()): Promise<boolean> {
  const usados = await tokensDelMes(db, tenantId, ahora);
  if (usados === null) return false;
  const c = await db.from("agent_ai_context").select("limite_tokens_mes").eq("tenant_id", tenantId).maybeSingle();
  return topeAlcanzado(usados, c.error ? undefined : c.data?.limite_tokens_mes);
}

/** Anota los tokens de una respuesta de Anthropic al negocio. Nunca lanza error. */
export async function anotarTokens(db: any, tenantId: string, respuesta: unknown, ahora = Date.now()): Promise<void> {
  const t = tokensDeRespuesta(respuesta);
  if (!t || !tenantId) return;
  try {
    await db.rpc("sumar_tokens_agente", { p_tenant: tenantId, p_mes: mesChile(ahora), p_entrada: t.entrada, p_salida: t.salida });
    // Justo al cruzar el tope se avisa una vez: antes la IA se apagaba en silencio y todo empezaba a llegarle al dueño.
    const usados = await tokensDelMes(db, tenantId, ahora);
    if (usados === null) return;
    const c = await db.from("agent_ai_context").select("limite_tokens_mes").eq("tenant_id", tenantId).maybeSingle();
    if (!cruzoElTope(usados, t.entrada + t.salida, c.error ? undefined : c.data?.limite_tokens_mes)) return;
    const { notify } = await import("../notify");
    await notify({ tenantId, kind: "whatsapp_attention", roles: ["admin"], title: "🤖 La IA del agente llegó a su tope del mes", body: "Desde ahora responde solo con reglas fijas y te derivará más mensajes. Vuelve sola el día 1, o se puede subir el tope.", url: "/dashboard/whatsapp-chats" });
  } catch { /* sin la 202 o sin avisos: no afecta la respuesta */ }
}
