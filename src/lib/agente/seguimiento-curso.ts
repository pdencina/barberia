// Quien pidió información del curso y no siguió recibe UN solo recordatorio en la vida, entre 3 y 20 horas después. Apagado por defecto (migración 227).
// Mismo cuidado que seguimiento-reserva.ts: dentro de las 24 h en que se puede escribir gratis, de 10:00 a 21:00, y nunca si se despidió, ya quiere su cupo,
// pidió no ser contactado o lo atiende una persona. Sin urgencias, descuentos ni cupos inventados.
import { ahoraChile } from "./disponibilidad";
import { tokenDeNegocio } from "./token-meta";
import { registrarChat } from "./chats";
import { MARCA_PAUSA, MARCA_REANUDA } from "./pausa";
import { registrarEntradaAnuncio, TIPO_SEGUIMIENTO } from "./embudo-anuncios";
import { enviarBotones } from "./whatsapp-meta";
import { enConversacionDeCurso, quiereInscribirse } from "./curso";
import { esCierreConversacion } from "./menu";
import { armarOpciones } from "./botones";
import type { MensajeCorto } from "./seguimiento-reserva";

const H = 3600000;
export const SEGUIMIENTO_CURSO = armarOpciones("¡Hola! 🙂 ¿Te quedó alguna duda del curso de barbería? Te la respondo por aquí, y si quieres te ayudo a reservar tu cupo.", [
  { id: "c_cupo", title: "Reservar mi cupo" }, { id: "c_mas", title: "Tengo una duda" }, { id: "c_nogracias", title: "No, gracias" },
]);
export const horaDeSeguimientoCurso = (minutos: number) => minutos >= 10 * 60 && minutos < 21 * 60;
/** ¿Corresponde escribirle? `ms`: sus últimos mensajes, del más nuevo al más antiguo. */
export function correspondeSeguimientoCurso(ms: MensajeCorto[], ahora: number): boolean {
  const entrantes = ms.filter((m) => m.direccion === "entrante"), ultimo = entrantes[0];
  if (!ultimo) return false;
  const pasado = ahora - Date.parse(ultimo.created_at);
  if (pasado < 3 * H || pasado > 20 * H) return false;
  const marca = ms.find((m) => m.texto === MARCA_PAUSA || m.texto === MARCA_REANUDA);
  if (marca?.texto === MARCA_PAUSA) return false;
  const textos = entrantes.filter((m) => ahora - Date.parse(m.created_at) < 72 * H).map((m) => m.texto).reverse();
  if (!enConversacionDeCurso(textos) || esCierreConversacion(ultimo.texto) || /^no gracias|\bno (?:me interesa|puedo)\b/i.test(ultimo.texto)) return false;
  // Ya pidió su cupo, mandó un comprobante o pidió hablar con alguien: eso lo sigue una persona.
  if (textos.some((t) => quiereInscribirse(t) || /^\[(?:imagen|documento)|transferir el abono|abono del curso|hablar con el equipo/i.test(t))) return false;
  if (ms.some((m) => m.direccion === "saliente" && m.texto.startsWith(SEGUIMIENTO_CURSO.lista.cuerpo))) return false;
  return !ms.some((m) => m.direccion === "saliente" && /^\[(?:manual|tel[eé]fono)\]/i.test(m.texto) && ahora - Date.parse(m.created_at) < 24 * H);
}

export async function enviarSeguimientosCurso(db: any, ahora = Date.now()): Promise<number> {
  if (!horaDeSeguimientoCurso(ahoraChile(ahora).minutos)) return 0;
  const n = await db.from("agent_whatsapp_settings").select("tenant_id,phone_number_id,phone_number_id_2").eq("enabled", true).eq("seguimiento_curso", true);
  if (n.error) return 0; // sin la migración 227
  let enviados = 0;
  for (const neg of (n.data ?? []) as any[]) {
    if (!neg.phone_number_id || neg.phone_number_id_2) continue; // con dos números no se sabe por cuál escribió
    const l = await db.from("agent_leads").select("telefono").eq("tenant_id", neg.tenant_id).eq("no_contactar", false).is("seguimiento_curso_at", null).gte("ultima_vez", new Date(ahora - 21 * H).toISOString()).lte("ultima_vez", new Date(ahora - 3 * H).toISOString()).limit(60);
    for (const lead of (l.data ?? []) as any[]) {
      try {
        const para = String(lead.telefono ?? "").replace(/\D/g, ""); if (para.length < 10) continue;
        const m = await db.from("agent_chats").select("direccion,texto,created_at,contact_hash,canal").eq("tenant_id", neg.tenant_id).eq("telefono", para).order("created_at", { ascending: false }).limit(40);
        const ms = (m.data ?? []) as any[];
        if (!ms.length || ms[0].canal === "instagram" || !correspondeSeguimientoCurso(ms, ahora)) continue;
        const [baja, abierta] = await Promise.all([
          db.from("agent_contact_optouts").select("id").eq("tenant_id", neg.tenant_id).eq("contact_hash", ms[0].contact_hash).maybeSingle(),
          db.from("agent_consultas").select("id").eq("tenant_id", neg.tenant_id).eq("contact_hash", ms[0].contact_hash).eq("estado", "abierta").limit(1),
        ]);
        if (baja.error || baja.data || abierta.error || abierta.data?.length) continue; // ante la duda, no se escribe
        // Se marca antes de enviar: dos ejecuciones a la vez no lo mandan dos veces, y nunca se repite.
        const u = await db.from("agent_leads").update({ seguimiento_curso_at: new Date(ahora).toISOString() }).eq("tenant_id", neg.tenant_id).eq("telefono", lead.telefono).is("seguimiento_curso_at", null).select("telefono");
        if (u.error || !u.data?.length) continue;
        const o = SEGUIMIENTO_CURSO.lista;
        const r = await enviarBotones({ para, cuerpo: o.cuerpo, botones: o.filas.map(({ id, title }) => ({ id, title })) }, { token: await tokenDeNegocio(db, neg.tenant_id), version: process.env.WHATSAPP_API_VERSION ?? "", phone_number_id: String(neg.phone_number_id), fetch: (url: any, op: any) => fetch(url, { ...op, signal: AbortSignal.timeout(5000) }) });
        if (r.estado !== "aceptado") continue;
        enviados++;
        await registrarChat(db, { tenantId: neg.tenant_id, contactHash: ms[0].contact_hash, telefono: para, direccion: "saliente", tipo: "lista", texto: SEGUIMIENTO_CURSO.texto });
        await registrarEntradaAnuncio(db, { tenantId: neg.tenant_id, telefono: para, texto: "curso", anuncio: { anuncioId: "", tipo: TIPO_SEGUIMIENTO, titular: "Recordatorio del curso" }, ahora });
      } catch { /* uno que falla no detiene al resto */ }
    }
  }
  return enviados;
}
