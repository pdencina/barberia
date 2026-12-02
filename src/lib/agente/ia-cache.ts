// Ahorro de IA sin cambiar lo que ve el cliente: el contexto del negocio (hasta 30.000 caracteres) se repite igual en cada llamada,
// así que se marca como "cacheable" (Anthropic cobra ~10% al releerlo). Apagado por defecto: AGENTE_IA_CACHE=1 lo enciende.
// Lógica pura (sin red) para poder probarla.
export type BloqueSistema = { type: "text"; text: string; cache_control?: { type: "ephemeral" } };

/** `base` = parte estable (instrucciones + contexto); `extra` = lo que cambia por mensaje (reglas de historial/curso). Sin caché: texto único, igual que antes. */
export function armarSistema(base: string, extra: string, cache: boolean): string | BloqueSistema[] {
  if (!cache) return base + extra;
  const bloques: BloqueSistema[] = [{ type: "text", text: base, cache_control: { type: "ephemeral" } }];
  if (extra) bloques.push({ type: "text", text: extra });
  return bloques;
}

export const cacheActivo = (env: Record<string, string | undefined> = process.env) => env.AGENTE_IA_CACHE === "1";

export interface UsoIA { entrada: number; salida: number; lecturaCache: number; escrituraCache: number }
/** Lee `usage` de la respuesta de Anthropic. Solo números: nunca texto del cliente. null si no viene. */
export function leerUso(j: any): UsoIA | null {
  const u = j?.usage;
  if (!u || typeof u !== "object") return null;
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  return { entrada: n(u.input_tokens), salida: n(u.output_tokens), lecturaCache: n(u.cache_read_input_tokens), escrituraCache: n(u.cache_creation_input_tokens) };
}

/** Porcentaje de la entrada que salió de caché (0–100). Sirve para ver si el caché realmente funciona (bajo el mínimo de tokens no avisa). */
export function aciertoCache(u: UsoIA): number {
  const total = u.entrada + u.lecturaCache + u.escrituraCache;
  return total ? Math.round((u.lecturaCache / total) * 100) : 0;
}

/** Línea para los logs de Vercel (solo con AGENTE_IA_USO_LOG=1). Sin datos personales. */
export function lineaUso(etapa: string, u: UsoIA): string {
  return `[agente-ia-uso] ${JSON.stringify({ etapa, ...u, acierto: aciertoCache(u) })}`;
}

/** Línea para los logs cuando Anthropic rechaza la llamada: estado y tipo/mensaje del error, recortado. Sin texto del cliente. */
export function lineaError(etapa: string, estado: number, cuerpo: string): string {
  let msg = "";
  try { const e = JSON.parse(cuerpo)?.error; msg = `${typeof e?.type === "string" ? e.type : ""}: ${typeof e?.message === "string" ? e.message : ""}`; } catch { msg = String(cuerpo).slice(0, 200); }
  return `[agente-ia-error] ${JSON.stringify({ etapa, estado, error: msg.slice(0, 300) })}`;
}
