// Mensajes con varias preguntas ("cuánto vale el curso y cuándo empieza?"). Se parte en consultas de una sola intención, cada una pasa
// por el mismo respondedor de siempre y las respuestas se juntan. Falla cerrado: si UNA parte no tiene respuesta, no se responde nada
// de forma parcial (queda el flujo de antes). Apagado por defecto: AGENTE_MULTI_PREGUNTA=1. Lógica pura, sin red.
export const MAX_PARTES = 3;
const INTERROGATIVA = "(?:cu[aá]nto|cu[aá]ntos|cu[aá]ntas|cu[aá]ndo|cu[aá]l|cu[aá]les|d[oó]nde|c[oó]mo|qu[eé]|qui[eé]n|por qu[eé]|para qu[eé]|tienen|tiene|hay|puedo|puede|se puede|aceptan|hacen|atienden|abren|dan|incluye)";
const CORTE_Y = new RegExp(`\\s+(?:y|e|tambi[eé]n|y tambi[eé]n|adem[aá]s)\\s+(?=${INTERROGATIVA}(?:\\s|$))`, "i");

export const multiPreguntaActivo = (env: Record<string, string | undefined> = process.env) => env.AGENTE_MULTI_PREGUNTA === "1";

const palabras = (t: string) => t.split(/\s+/).filter(Boolean).length;

/** Devuelve 2–3 partes, o null si el mensaje es de una sola pregunta (o se pasa de MAX_PARTES: ahí es mejor derivar). */
export function partirPreguntas(texto: unknown): string[] | null {
  if (typeof texto !== "string") return null;
  const t = texto.replace(/[¿]/g, "").replace(/\s+/g, " ").trim();
  if (t.length < 8 || t.length > 400) return null;
  // 1) por signos de pregunta o saltos de línea; 2) dentro de cada trozo, por "y <palabra interrogativa>".
  let trozos = texto.replace(/¿/g, "").split(/\?+|\n+/).map((x) => x.trim()).filter(Boolean);
  trozos = trozos.flatMap((x) => x.split(CORTE_Y)).map((x) => x.replace(/^[,;.\s]+|[,;.\s]+$/g, "")).filter(Boolean);
  if (trozos.length < 2 || trozos.length > MAX_PARTES) return null;
  if (trozos.some((x) => palabras(x) < 2)) return null; // "hola?" / "ok" no son una consulta
  return trozos;
}

/** Responde cada parte con `responder` (null = no sabe). Solo devuelve texto si TODAS tienen respuesta; si no, null (flujo de antes). */
export async function responderPartes(texto: unknown, responder: (parte: string) => Promise<string | null>): Promise<string | null> {
  const partes = partirPreguntas(texto);
  if (!partes) return null;
  const salida: string[] = [];
  for (const p of partes) {
    let r: string | null = null;
    try { r = await responder(p); } catch { r = null; }
    if (!r || !r.trim()) return null;
    if (!salida.includes(r.trim())) salida.push(r.trim());
  }
  return salida.join("\n\n");
}
