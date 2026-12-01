// Interesados: quien escribe por WhatsApp queda guardado (número, primer mensaje, tema) aunque no reserve.
// Los mensajes se borran a los 14 días; esta lista no. Nunca debe romper la atención: todo es "mejor esfuerzo".
import { senalCurso } from "./curso";

export type TemaInteresado = "curso" | "barberia" | "otro";
export const temaDe = (texto: string): TemaInteresado => { const s = senalCurso(texto); return s === "curso" ? "curso" : s === "barberia" ? "barberia" : "otro"; };
const esMarca = (t: string) => /^\[[a-z]+(?::\d+)?\]$/.test(t);

export async function registrarInteresado(db: any, r: { tenantId: string; telefono: string | null; texto: string; ahora?: number; origen?: string }): Promise<void> {
  try {
    const tel = (r.telefono ?? "").replace(/\D/g, "").slice(0, 15);
    if (tel.length < 8) return;
    const ahora = new Date(r.ahora ?? Date.now()).toISOString();
    const texto = esMarca(r.texto) ? "" : r.texto.replace(/\s+/g, " ").trim().slice(0, 300);
    const ya = await db.from("agent_leads").select("id,mensajes,tema,origen").eq("tenant_id", r.tenantId).eq("telefono", tel).maybeSingle();
    if (ya.error) return; // sin la tabla (falta la migración 196): la atención sigue igual
    if (!ya.data) {
      // El número del dueño o de un administrador no es un interesado.
      const adm = await db.from("agent_admin_contacts").select("telefono").eq("tenant_id", r.tenantId);
      if (((adm.data ?? []) as any[]).some((a) => String(a.telefono).replace(/\D/g, "") === tel)) return;
      const fila = { tenant_id: r.tenantId, telefono: tel, primer_mensaje: texto || null, tema: texto ? temaDe(texto) : "otro", primera_vez: ahora, ultima_vez: ahora };
      const ins = r.origen ? await db.from("agent_leads").insert({ ...fila, origen: r.origen }) : { error: null };
      if (!r.origen || ins.error) await db.from("agent_leads").insert(fila); // sin la migración 197, se guarda igual sin el origen
      return;
    }
    if (r.origen && !ya.data.origen) await db.from("agent_leads").update({ origen: r.origen }).eq("id", ya.data.id); // si falta la 197, falla en silencio
    const cambios: Record<string, unknown> = { mensajes: Number(ya.data.mensajes ?? 1) + 1, ultima_vez: ahora };
    if (texto && ya.data.tema === "otro") { const t = temaDe(texto); if (t !== "otro") cambios.tema = t; }
    await db.from("agent_leads").update(cambios).eq("id", ya.data.id);
  } catch { /* la lista es un extra */ }
}

/** De un mensaje de Meta que llegó desde un anuncio: "Anuncio: titular". Solo el tipo y el titular, nunca el identificador del clic. */
export function origenDeReferral(ref: unknown): string | null {
  if (!ref || typeof ref !== "object") return null;
  const r = ref as Record<string, unknown>;
  const tipo = r.source_type === "ad" ? "Anuncio" : r.source_type === "post" ? "Publicación" : "Enlace de Meta";
  const titular = typeof r.headline === "string" ? r.headline.replace(/\s+/g, " ").trim().slice(0, 100) : "";
  return titular ? `${tipo}: ${titular}` : tipo;
}
/** Mapa id de mensaje -> origen, tomado del aviso crudo de Meta. */
export function origenesDelAviso(payload: unknown): Map<string, string> {
  const m = new Map<string, string>();
  try {
    for (const e of (payload as any)?.entry ?? []) for (const c of e?.changes ?? []) for (const msg of c?.value?.messages ?? []) {
      const o = origenDeReferral(msg?.referral); if (o && typeof msg?.id === "string") m.set(msg.id, o);
    }
  } catch { /* sin origen */ }
  return m;
}
