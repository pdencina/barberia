import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { contextoChats } from "@/lib/agente/chats-acceso";
import { elegirClientes, elegirDestinatarios, enviarMasivo, MAX_POR_ENVIO } from "@/lib/agente/envio-masivo";

// Envío masivo con plantilla aprobada. APAGADO por defecto: solo funciona con AGENTE_ENVIO_MASIVO=1 en Vercel. Solo administración.
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const TEMAS = new Set(["curso", "barberia", "otro"]);
const encendido = () => process.env.AGENTE_ENVIO_MASIVO === "1";
const FALTA_222 = "Falta aplicar la migración 222";

export async function GET(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const db = createAdminSupabase();
  const tema = req.nextUrl.searchParams.get("tema");
  const sal = process.env.AGENTE_CONTACT_HASH_SALT ?? "";
  const publico = req.nextUrl.searchParams.get("publico") === "interesados" ? "interesados" : "clientes";
  const sel = await (publico === "clientes" ? elegirClientes(db, c.tenantId, sal) : elegirDestinatarios(db, c.tenantId, sal, tema && TEMAS.has(tema) ? tema : null)).catch(() => null);
  const h = await db.from("agent_envios_masivos").select("id,plantilla,tema,elegibles,enviados,fallidos,creado").eq("tenant_id", c.tenantId).order("creado", { ascending: false }).limit(10);
  return NextResponse.json({ encendido: encendido(), maxPorEnvio: MAX_POR_ENVIO, elegibles: sel?.elegibles ?? 0, excluidos: sel?.excluidos ?? null, historial: h.error ? [] : h.data, aviso: publico === "clientes" && !sel ? FALTA_222 : null });
}

export async function POST(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  if (!encendido()) return NextResponse.json({ error: "El envío masivo está apagado. Pablo o Nico deben activarlo en Vercel (AGENTE_ENVIO_MASIVO=1)." }, { status: 409 });
  const b = await req.json().catch(() => null);
  const plantilla = typeof b?.plantilla === "string" ? b.plantilla.trim() : "";
  const idioma = typeof b?.idioma === "string" && b.idioma ? b.idioma : "es";
  const tema = typeof b?.tema === "string" && TEMAS.has(b.tema) ? b.tema : null;
  if (!/^[a-z0-9_]{1,512}$/.test(plantilla)) return NextResponse.json({ error: "El nombre de la plantilla solo lleva minúsculas, números y guion bajo (como en Meta)." }, { status: 400 });
  if (b?.confirmar !== "ENVIAR") return NextResponse.json({ error: "Falta confirmar escribiendo ENVIAR." }, { status: 400 });
  const db = createAdminSupabase();
  const aj = await db.from("agent_whatsapp_settings").select("phone_number_id").eq("tenant_id", c.tenantId).maybeSingle();
  if (aj.error || !aj.data?.phone_number_id) return NextResponse.json({ error: "El negocio no tiene WhatsApp conectado" }, { status: 409 });
  const publico = b?.publico === "interesados" ? "interesados" : "clientes";
  const sal = process.env.AGENTE_CONTACT_HASH_SALT ?? "";
  if (!sal) return NextResponse.json({ error: "Falta AGENTE_CONTACT_HASH_SALT en Vercel: sin ella no se respetan las bajas." }, { status: 409 });
  const sel = await (publico === "clientes" ? elegirClientes(db, c.tenantId, sal) : elegirDestinatarios(db, c.tenantId, sal, tema)).catch(() => null);
  if (!sel) return NextResponse.json({ error: publico === "clientes" ? FALTA_222 : "No se pudo armar la lista" }, { status: 409 });
  if (!sel.elegibles) return NextResponse.json({ error: "No hay nadie elegible: nadie con permiso, o ya recibieron un envío hace poco." }, { status: 409 });
  const r = await enviarMasivo(db, { tenantId: c.tenantId, plantilla, idioma, tema: publico === "clientes" ? null : tema, publico, sal, destinatarios: sel.destinatarios, meta: { fetch: (u, o) => fetch(u, o) as any, token: process.env.WHATSAPP_ACCESS_TOKEN ?? "", version: process.env.WHATSAPP_API_VERSION ?? "", phone_number_id: String(aj.data.phone_number_id) } });
  return NextResponse.json({ ok: true, ...r, elegibles: sel.elegibles });
}
