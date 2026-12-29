// Comentarios de Instagram que preguntan por el curso: un mensaje privado con la info y una respuesta corta pública.
// Lógica pura: sin entorno global ni red propia.
import { textoResumenCurso } from "./menu";

export interface ComentarioInstagram { id: string; cuentaId: string; autorId: string; usuario: string | null; publicacionId: string | null; texto: string }

const obj = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);
const idNumerico = (v: unknown): v is string => typeof v === "string" && /^\d{5,30}$/.test(v);
const normal = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Comentarios nuevos de otras personas. Se ignoran los de la propia cuenta y las respuestas dentro de un hilo. */
export function extraerComentariosInstagram(payload: unknown): ComentarioInstagram[] {
  const salida: ComentarioInstagram[] = [];
  if (!obj(payload) || payload.object !== "instagram" || !Array.isArray(payload.entry)) return salida;
  for (const e of payload.entry.slice(0, 20)) {
    if (!obj(e) || !idNumerico(e.id) || !Array.isArray(e.changes)) continue;
    for (const c of e.changes.slice(0, 50)) {
      const v = obj(c) && c.field === "comments" ? c.value : null;
      if (!obj(v) || !idNumerico(v.id) || !obj(v.from) || !idNumerico(v.from.id) || v.from.id === e.id || v.parent_id) continue;
      if (typeof v.text !== "string" || !v.text.trim()) continue;
      const u = v.from.username;
      salida.push({ id: v.id, cuentaId: e.id, autorId: v.from.id, texto: v.text.slice(0, 500),
        usuario: typeof u === "string" && /^[A-Za-z0-9._]{1,40}$/.test(u) ? `@${u}` : null,
        publicacionId: obj(v.media) && idNumerico(v.media.id) ? v.media.id : null });
    }
  }
  return salida;
}

/** "si": nombra el curso. "segun-publicacion": pide info sin decir de qué (vale solo si la publicación es del curso). */
export function pideCurso(texto: string): "si" | "segun-publicacion" | "no" {
  const t = normal(texto);
  if (/\b(curso|cursos|malla)\b/.test(t)) return "si";
  return /\b(info|informacion|precio|valor|cuanto|cupos?|inscri\w*|fechas?|horarios?|me interesa|interesad[oa])\b/.test(t) ? "segun-publicacion" : "no";
}
export const publicacionEsDeCurso = (leyenda: string | null) => !!leyenda && /\bcurso/.test(normal(leyenda));

export const TITULO_RESUMEN_CURSO = textoResumenCurso().split("\n")[0];
/** Resumen del curso para el mensaje privado (sin la línea del PDF, que aquí no se envía). */
export function textoPrivadoCurso(): string {
  return textoResumenCurso()
    .replace(/\n\n📄[^\n]*/, "")
    .replace(/Si tienes otra duda.*$/, "Respóndenos por aquí: escribe *malla*, *valor*, *fechas* o *video*.");
}
export const RESPUESTA_PUBLICA_CURSO = "¡Hola! Te enviamos la info del curso por mensaje 📩";

interface Deps { token: string; version: string; fetch: typeof fetch }
const valido = (d: Deps) => !!d.token.trim() && /^v\d+\.\d+$/.test(d.version);
async function post(url: string, cuerpo: unknown, d: Deps): Promise<boolean> {
  try {
    const r = await d.fetch(url, { method: "POST", redirect: "error", headers: { Authorization: `Bearer ${d.token}`, "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    if (r.status >= 200 && r.status < 300) return true;
    let motivo = ""; try { const j: any = await (r as any).json(); motivo = String(j?.error?.message ?? "").slice(0, 200); } catch { /* sin cuerpo */ }
    console.error(`[instagram] comentario rechazado ${r.status} ${motivo}`);
    return false;
  } catch { return false; }
}

export async function leyendaPublicacion(id: string | null, d: Deps): Promise<string | null> {
  try {
    if (!idNumerico(id) || !valido(d)) return null;
    const r = await d.fetch(`https://graph.facebook.com/${d.version}/${id}?fields=caption`, { redirect: "error", headers: { Authorization: `Bearer ${d.token}` } });
    if (r.status < 200 || r.status >= 300) return null;
    const j: any = await r.json();
    return typeof j?.caption === "string" ? j.caption : null;
  } catch { return null; }
}
/** Meta permite un solo mensaje privado por comentario, hasta 7 días después. Instagram no muestra negritas. */
export async function enviarPrivadoPorComentario(c: { cuentaId: string; id: string }, texto: string, d: Deps): Promise<boolean> {
  if (!valido(d) || !idNumerico(c.cuentaId) || !idNumerico(c.id)) return false;
  return post(`https://graph.facebook.com/${d.version}/${c.cuentaId}/messages`, { recipient: { comment_id: c.id }, message: { text: texto.replace(/\*/g, "").slice(0, 1000) } }, d);
}
export async function responderComentario(id: string, texto: string, d: Deps): Promise<boolean> {
  if (!valido(d) || !idNumerico(id)) return false;
  return post(`https://graph.facebook.com/${d.version}/${id}/replies`, { message: texto }, d);
}
