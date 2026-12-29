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

// ---- Permiso para promociones (opt-in) ----
/** "quiero recibir promociones", "me interesan las novedades", "promos": el cliente acepta recibir mensajes comerciales. */
export function aceptaPromociones(texto: string): boolean {
  const n = texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim();
  if (!n || n.split(" ").length > 12) return false;
  if (/\b(no|nada de|sin)\b.{0,20}\b(promo|oferta|novedad|descuento)/.test(n)) return false;
  return /\b(quiero|quisiera|me gustaria|me interesa\w*|mandame|enviame|avisame|si)\b.{0,30}\b(promo\w*|ofertas?|novedades|descuentos?)\b/.test(n) || /^(promos?|promociones|novedades|ofertas)$/.test(n);
}
/** Pregunta que sigue al resumen del curso (con botones: ver FILAS_PROMO_CURSO). */
export const PREGUNTA_PROMO_CURSO = "🎁 Tenemos una promoción para el curso de barbería. ¿Quieres que te la enviemos?";
export const TEXTO_PROMO_SI = "¡Listo! 🙌 Te enviaremos la promoción del curso por aquí. Si ya no quieres recibir promociones, escribe *baja*.";
export const TEXTO_PROMO_NO = "¡Sin problema! 🙌 Si tienes otra duda del curso, pregúntame por aquí.";
export const textoAceptaPromociones = (negocio?: string | null) => `¡Listo! Te avisaremos de promociones y novedades${negocio?.trim() ? ` de ${negocio.trim()}` : ""}. Si ya no quieres recibirlas, escribe *baja* y lo registramos.`;

/** Marca el permiso (o la baja) del contacto. Mejor esfuerzo: nunca rompe la atención. */
export async function marcarPromociones(db: any, tenantId: string, telefono: string | null, estado: "acepta" | "baja"): Promise<void> {
  try {
    const tel = (telefono ?? "").replace(/\D/g, "");
    if (tel.length < 8) return;
    const cambios = estado === "acepta" ? { acepta_promociones: true, no_contactar: false, acepta_desde: new Date().toISOString() } : { acepta_promociones: false, no_contactar: true };
    const r = await db.from("agent_leads").update(cambios).eq("tenant_id", tenantId).eq("telefono", tel);
    if (r.error && estado === "acepta") await db.from("agent_leads").update({ acepta_promociones: true, no_contactar: false }).eq("tenant_id", tenantId).eq("telefono", tel); // sin la migración 208
  } catch { /* extra */ }
}
