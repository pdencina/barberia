import { tokenDeNegocio } from "./token-meta";
// Una vez al día (20:00 a 21:59, hora de Chile) el agente le escribe al dueño: resumen del día y la primera pregunta para aprender.
// Solo si el negocio lo encendió y si WhatsApp permite escribirle (le escribió al bot en las últimas 23 h).
import { ahoraChile } from "./disponibilidad";
import { ventanaAbierta } from "./aviso-dueno";
import { resumenParaDueno } from "./resumen-datos";
import { registrarChat } from "./chats";
import { manejarAprendizaje, botonesDeAprender } from "./aprender-whatsapp";
import { operacionesAprender } from "./aprender-whatsapp-datos";
import { enviarTexto, enviarBotones, hashContactoWhatsApp } from "./whatsapp-meta";

export const horaDeAprender = (minutos: number) => minutos >= 20 * 60 && minutos < 22 * 60;

export async function enviarAprendizajeDiario(db: any, ahora = Date.now()): Promise<number> {
  const { fecha, minutos } = ahoraChile(ahora);
  if (!horaDeAprender(minutos)) return 0;
  const r = await db.from("agent_whatsapp_settings").select("tenant_id,phone_number_id,aprender_ultimo").eq("aprender_diario", true);
  if (r.error) return 0; // sin la migración 190
  let enviados = 0;
  for (const n of (r.data ?? []) as any[]) {
    if (n.aprender_ultimo === fecha || !n.phone_number_id) continue;
    const admin = await db.from("agent_admin_contacts").select("telefono").eq("tenant_id", n.tenant_id).limit(1).maybeSingle();
    const para = admin.data?.telefono ? String(admin.data.telefono) : "";
    if (!para) continue;
    const ultimo = await db.from("agent_chats").select("created_at").eq("tenant_id", n.tenant_id).eq("telefono", para).eq("direccion", "entrante").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!ventanaAbierta(ultimo.data?.created_at, ahora)) continue;
    // Se marca antes de enviar (y solo una vez): dos ejecuciones a la vez no duplican.
    const marca = await db.from("agent_whatsapp_settings").update({ aprender_ultimo: fecha }).eq("tenant_id", n.tenant_id).or(`aprender_ultimo.is.null,aprender_ultimo.neq.${fecha}`).select("tenant_id");
    if (marca.error || !marca.data?.length) continue;
    const meta = { token: await tokenDeNegocio(db, n.tenant_id), version: process.env.WHATSAPP_API_VERSION ?? "", phone_number_id: String(n.phone_number_id), fetch: (url: any, o: any) => fetch(url, { ...o, signal: AbortSignal.timeout(5000) }) };
    const enviar = async (texto: string) => {
      const botones = botonesDeAprender(texto);
      let e = botones && texto.length <= 1024 ? await enviarBotones({ para, cuerpo: texto, botones }, meta) : null;
      if (!e || e.estado !== "aceptado") e = await enviarTexto({ para, texto }, meta);
      if (e.estado === "aceptado") { enviados++; await registrarChat(db, { tenantId: n.tenant_id, contactHash: hashContactoWhatsApp(process.env.AGENTE_CONTACT_HASH_SALT ?? "", n.tenant_id, para), telefono: para, direccion: "saliente", tipo: "texto", texto }); }
    };
    await enviar(await resumenParaDueno(db, n.tenant_id, ahora));
    const pregunta = await manejarAprendizaje("aprender", operacionesAprender(db, n.tenant_id));
    if (pregunta) await enviar(pregunta);
  }
  return enviados;
}
