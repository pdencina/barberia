// Casos que "esperan a una persona" y en realidad ya se resolvieron: su hora quedó confirmada, cancelada, cambiada o reservada.
// Se miran la pregunta y la agenda, sin IA. Lo de dinero, reclamos e imágenes NUNCA se cierra solo: lo cierra una persona.
import { intencionDeDerivacion } from "./derivacion";
import { normalizar } from "./faq-fija";
import { diceConfirmarHora } from "./pedidos-claros";
import { MARCA_CERRADO } from "./resumen";
import { paredSantiago } from "./recordatorios-whatsapp";

export interface CasoAbierto { id: string; contact_hash: string; telefono: string; pregunta: string; tipo?: string | null; created_at: string }
/** inicio = "YYYY-MM-DDTHH:mm" (hora de Chile). `tocada` = última vez que cambió. */
export interface CitaDelCaso { inicio: string; estado: string; creada: string; tocada: string }

const SOLO_PERSONA = /\b(?:pago|pague|pagar|pagado|transfer\w*|deposit\w*|devol\w*|devuel\w*|reembols\w*|abono|abone|plata|dinero|cobr\w*|reclam\w*|queja\w*|molest\w*|estafa\w*|problema|factura|boleta)\b/;
export const soloLoCierraUnaPersona = (c: { pregunta: string; tipo?: string | null }) => c.tipo === "imagen" || c.pregunta.includes("📎") || SOLO_PERSONA.test(normalizar(c.pregunta));
const PIDE_HORA = /\b(?:cortarme|corte|agendar|reservar|reserva|tienen hora|quiero hora|una hora|cupos?)\b/;
const AFUERA = /\besta afuera\b/, NO_VIENE = /\bno va a asistir\b/;
const ACTIVA = new Set(["scheduled", "confirmed", "in_progress", "completed"]);
const HORAS_AFUERA = 2;

export function casoResuelto(c: CasoAbierto, citas: CitaDelCaso[], ahora: number): boolean {
  if (soloLoCierraUnaPersona(c)) return false;
  const creado = Date.parse(c.created_at), pared = paredSantiago(creado).slice(0, 16), t = normalizar(c.pregunta);
  if (AFUERA.test(t)) return ahora - creado > HORAS_AFUERA * 3600000;
  // Una pregunta aparte ("¿y tienen estacionamiento?") mantiene el caso abierto.
  const partes = c.pregunta.split(" / ").map((x) => x.trim()).filter(Boolean);
  if (partes.slice(1).some((x) => /[?¿]/.test(x))) return false;
  const desde = citas.filter((x) => x.inicio >= pared), nueva = desde.some((x) => ACTIVA.has(x.estado) && Date.parse(x.creada) >= creado);
  if (partes.some((x) => diceConfirmarHora(x))) return desde.some((x) => x.estado === "confirmed" || x.estado === "completed") && !desde.some((x) => x.estado === "scheduled");
  const intencion = partes.map(intencionDeDerivacion).find((x) => x !== null) ?? null;
  if (intencion === "cancelar" || NO_VIENE.test(t)) return desde.some((x) => x.estado === "cancelled" && Date.parse(x.tocada) >= creado);
  if (intencion === "cambiar" || intencion === "hora" || PIDE_HORA.test(t)) return nueva;
  return false;
}

/** Saca el caso de los pendientes y deja «Caso cerrado» en la conversación. No le escribe al cliente. false = otra ejecución ya lo cerró. */
export async function cerrarCaso(db: any, tenantId: string, c: { id: string; contact_hash: string; telefono: string }): Promise<boolean> {
  const b = await db.from("agent_consultas").delete().eq("tenant_id", tenantId).eq("id", c.id).select("id");
  if (b.error || !b.data?.length) return false;
  await db.from("agent_chats").insert({ tenant_id: tenantId, contact_hash: c.contact_hash, telefono: c.telefono, direccion: "saliente", tipo: "otro", texto: MARCA_CERRADO });
  return true;
}

/** Cierra los que ya están resueltos en la agenda. Mejor esfuerzo: si algo falla, el caso sigue abierto. */
export async function cerrarResueltos(db: any, tenantId: string, ahora: number): Promise<number> {
  try {
    const r = await db.from("agent_consultas").select("id,contact_hash,telefono,pregunta,tipo,created_at").eq("tenant_id", tenantId).gte("created_at", new Date(ahora - 48 * 3600000).toISOString()).limit(25);
    const casos = ((r.error ? [] : r.data) ?? []) as CasoAbierto[];
    const hechos = await Promise.all(casos.filter((c) => !soloLoCierraUnaPersona(c)).map(async (c) => {
      const cola = String(c.telefono).replace(/\D/g, "").slice(-8);
      if (cola.length < 8) return false;
      const cl = await db.from("clients").select("id,phone").eq("tenant_id", tenantId).ilike("phone", `%${cola.split("").join("%")}%`).limit(50);
      const ids = ((cl.error ? [] : cl.data) ?? []).filter((x: any) => String(x.phone ?? "").replace(/\D/g, "").endsWith(cola)).map((x: any) => x.id);
      let citas: CitaDelCaso[] = [];
      if (ids.length) {
        const a = await db.from("appointments").select("start_time,status,created_at,updated_at,cancelled_at").eq("tenant_id", tenantId).in("client_id", ids).gte("start_time", paredSantiago(Date.parse(c.created_at)).slice(0, 10)).limit(20);
        if (a.error) return false;
        citas = ((a.data ?? []) as any[]).map((x) => ({ inicio: String(x.start_time).slice(0, 16).replace(" ", "T"), estado: String(x.status), creada: String(x.created_at), tocada: String(x.cancelled_at ?? x.updated_at ?? x.created_at) }));
      }
      return casoResuelto(c, citas, ahora) ? cerrarCaso(db, tenantId, c) : false;
    }));
    return hechos.filter(Boolean).length;
  } catch { return 0; }
}
