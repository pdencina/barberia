import { NextRequest, NextResponse } from "next/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createAdminSupabase } from "@/lib/supabase/server";
import { contextoChats, MARCA_MANUAL, VENTANA_RESPUESTA_MS } from "@/lib/agente/chats-acceso";
import { enviarArchivo, normalizarTelefonoWhatsApp } from "@/lib/agente/whatsapp-meta";
import { registrarChat } from "@/lib/agente/chats";
import { CATALOGO_ARCHIVOS, negocioConArchivos } from "@/lib/agente/archivos";
import { ARCHIVO_PROMO, promoCursoVigente } from "@/lib/agente/promo-curso";
import { tokenDeNegocio } from "@/lib/agente/token-meta";

// Envía la malla del curso (PDF del catálogo del agente) o, con `promo`, la imagen de la promoción vigente a un cliente desde el panel. Misma regla de 24 h que el texto.
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const cuerpo = await req.json().catch(() => null);
  const contacto = String(cuerpo?.contacto ?? "");
  if (!/^[a-f0-9]{16,128}$/.test(contacto)) return NextResponse.json({ error: "Conversación no válida" }, { status: 400 });
  const db = createAdminSupabase();
  const t = await db.from("tenants").select("slug").eq("id", c.tenantId).maybeSingle();
  if (t.error || !t.data?.slug || !negocioConArchivos(`https://www.re-booking.cl/b/${t.data.slug}`)) return NextResponse.json({ error: "Este negocio no tiene archivos para enviar" }, { status: 403 });
  const esPromo = cuerpo?.promo === true;
  if (esPromo && !promoCursoVigente(Date.now())) return NextResponse.json({ error: "La promoción ya terminó" }, { status: 409 });
  const archivo = esPromo ? ARCHIVO_PROMO : CATALOGO_ARCHIVOS.find((a) => a.clave === "malla-curso");
  if (!archivo) return NextResponse.json({ error: "No hay malla cargada" }, { status: 404 });
  const ult = await db.from("agent_chats").select("telefono,created_at").eq("tenant_id", c.tenantId).eq("contact_hash", contacto).eq("direccion", "entrante").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (ult.error || !ult.data?.telefono) return NextResponse.json({ error: "No encuentro el número de esta conversación" }, { status: 404 });
  if (Date.now() - new Date(ult.data.created_at).getTime() > VENTANA_RESPUESTA_MS) return NextResponse.json({ error: "Pasaron más de 24 horas desde el último mensaje del cliente. WhatsApp no deja escribirle libremente." }, { status: 409 });
  const para = normalizarTelefonoWhatsApp(`+${String(ult.data.telefono).replace(/\D/g, "")}`);
  if (!para) return NextResponse.json({ error: "Número no válido" }, { status: 400 });
  const aj = await db.from("agent_whatsapp_settings").select("phone_number_id").eq("tenant_id", c.tenantId).maybeSingle();
  if (aj.error || !aj.data?.phone_number_id) return NextResponse.json({ error: "El negocio no tiene WhatsApp conectado" }, { status: 409 });
  const bytes = new Uint8Array(readFileSync(path.join(process.cwd(), archivo.ruta)));
  const r = await enviarArchivo({ para, archivo: { nombre: archivo.nombre, mime: archivo.mime, bytes, caption: archivo.caption } }, { fetch: (u, o) => fetch(u, o) as any, token: await tokenDeNegocio(db, c.tenantId), version: process.env.WHATSAPP_API_VERSION ?? "", phone_number_id: String(aj.data.phone_number_id) });
  if (r.estado !== "aceptado") return NextResponse.json({ error: "WhatsApp no aceptó el archivo. Intenta de nuevo." }, { status: 502 });
  await registrarChat(db, { tenantId: c.tenantId, contactHash: contacto, telefono: para, direccion: "saliente", tipo: "texto", texto: MARCA_MANUAL + (esPromo ? "🎁 Promoción del curso enviada" : "📄 Malla del curso enviada") });
  return NextResponse.json({ ok: true });
}
