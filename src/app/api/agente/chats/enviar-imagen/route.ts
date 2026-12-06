import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { contextoChats, MARCA_MANUAL, VENTANA_RESPUESTA_MS } from "@/lib/agente/chats-acceso";
import { enviarArchivo, normalizarTelefonoWhatsApp } from "@/lib/agente/whatsapp-meta";
import { registrarChat } from "@/lib/agente/chats";

// Imagen manual del dueño a un cliente desde el panel (misma regla de 24 h que el texto). Solo JPG o PNG, hasta 4 MB.
export const dynamic = "force-dynamic";
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const form = await req.formData().catch(() => null);
  const contacto = String(form?.get("contacto") ?? "");
  const archivo = form?.get("archivo");
  const caption = String(form?.get("texto") ?? "").trim().slice(0, 1000);
  if (!/^[a-f0-9]{16,128}$/.test(contacto)) return NextResponse.json({ error: "Conversación no válida" }, { status: 400 });
  if (!(archivo instanceof File) || archivo.size === 0) return NextResponse.json({ error: "Elige una imagen" }, { status: 400 });
  if (archivo.type !== "image/jpeg" && archivo.type !== "image/png") return NextResponse.json({ error: "Solo se pueden enviar imágenes JPG o PNG" }, { status: 400 });
  if (archivo.size > MAX_BYTES) return NextResponse.json({ error: "La imagen pesa más de 4 MB. Elige una más liviana." }, { status: 413 });
  const db = createAdminSupabase();
  const ult = await db.from("agent_chats").select("telefono,created_at").eq("tenant_id", c.tenantId).eq("contact_hash", contacto).eq("direccion", "entrante").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (ult.error || !ult.data?.telefono) return NextResponse.json({ error: "No encuentro el número de esta conversación" }, { status: 404 });
  if (Date.now() - new Date(ult.data.created_at).getTime() > VENTANA_RESPUESTA_MS) return NextResponse.json({ error: "Pasaron más de 24 horas desde el último mensaje del cliente. WhatsApp no deja escribirle libremente; espera a que escriba o llámalo." }, { status: 409 });
  const para = normalizarTelefonoWhatsApp(`+${String(ult.data.telefono).replace(/\D/g, "")}`);
  if (!para) return NextResponse.json({ error: "Número no válido" }, { status: 400 });
  const aj = await db.from("agent_whatsapp_settings").select("phone_number_id").eq("tenant_id", c.tenantId).maybeSingle();
  if (aj.error || !aj.data?.phone_number_id) return NextResponse.json({ error: "El negocio no tiene WhatsApp conectado" }, { status: 409 });
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const nombre = `imagen.${archivo.type === "image/png" ? "png" : "jpg"}`;
  const r = await enviarArchivo({ para, archivo: { nombre, mime: archivo.type, bytes, ...(caption ? { caption } : {}) } }, { fetch: (u, o) => fetch(u, o) as any, token: process.env.WHATSAPP_ACCESS_TOKEN ?? "", version: process.env.WHATSAPP_API_VERSION ?? "", phone_number_id: String(aj.data.phone_number_id) });
  if (r.estado !== "aceptado") return NextResponse.json({ error: "WhatsApp no aceptó la imagen. Intenta de nuevo." }, { status: 502 });
  await registrarChat(db, { tenantId: c.tenantId, contactHash: contacto, telefono: para, direccion: "saliente", tipo: "texto", texto: MARCA_MANUAL + "📷 Imagen enviada" + (caption ? `: ${caption}` : "") });
  await db.from("agent_consultas").delete().eq("tenant_id", c.tenantId).eq("contact_hash", contacto);
  return NextResponse.json({ ok: true });
}
