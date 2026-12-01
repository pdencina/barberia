// Interesados: quien escribe por WhatsApp queda guardado (número, primer mensaje, tema) aunque no reserve.
// Los mensajes se borran a los 14 días; esta lista no. Nunca debe romper la atención: todo es "mejor esfuerzo".
import { senalCurso } from "./curso";

export type TemaInteresado = "curso" | "barberia" | "otro";
export const temaDe = (texto: string): TemaInteresado => { const s = senalCurso(texto); return s === "curso" ? "curso" : s === "barberia" ? "barberia" : "otro"; };
const esMarca = (t: string) => /^\[[a-z]+(?::\d+)?\]$/.test(t);

export async function registrarInteresado(db: any, r: { tenantId: string; telefono: string | null; texto: string; ahora?: number }): Promise<void> {
  try {
    const tel = (r.telefono ?? "").replace(/\D/g, "").slice(0, 15);
    if (tel.length < 8) return;
    const ahora = new Date(r.ahora ?? Date.now()).toISOString();
    const texto = esMarca(r.texto) ? "" : r.texto.replace(/\s+/g, " ").trim().slice(0, 300);
    const ya = await db.from("agent_leads").select("id,mensajes,tema").eq("tenant_id", r.tenantId).eq("telefono", tel).maybeSingle();
    if (ya.error) return; // sin la tabla (falta la migración 196): la atención sigue igual
    if (!ya.data) {
      // El número del dueño o de un administrador no es un interesado.
      const adm = await db.from("agent_admin_contacts").select("telefono").eq("tenant_id", r.tenantId);
      if (((adm.data ?? []) as any[]).some((a) => String(a.telefono).replace(/\D/g, "") === tel)) return;
      await db.from("agent_leads").insert({ tenant_id: r.tenantId, telefono: tel, primer_mensaje: texto || null, tema: texto ? temaDe(texto) : "otro", primera_vez: ahora, ultima_vez: ahora });
      return;
    }
    const cambios: Record<string, unknown> = { mensajes: Number(ya.data.mensajes ?? 1) + 1, ultima_vez: ahora };
    if (texto && ya.data.tema === "otro") { const t = temaDe(texto); if (t !== "otro") cambios.tema = t; }
    await db.from("agent_leads").update(cambios).eq("id", ya.data.id);
  } catch { /* la lista es un extra */ }
}
