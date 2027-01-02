import { tokenDeNegocio } from "@/lib/agente/token-meta";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { contextoChats } from "@/lib/agente/chats-acceso";
import { urlDeMetaPermitida } from "@/lib/agente/medio-meta";

// Muestra la foto o documento (comprobante) que mandó un cliente. Solo administración y solo si ese archivo pertenece a una conversación del negocio.
export const dynamic = "force-dynamic";

// El paso que falló va en la respuesta y en el registro: sin eso, todas las fallas se veían iguales. Nunca va el token ni la dirección.
function noDisponible(paso: string) {
  console.error(`[chats/medio] no disponible: ${paso}`);
  return NextResponse.json({ error: "El archivo ya no está disponible", paso }, { status: 404, headers: { "Content-Type": "application/json; charset=utf-8" } });
}

export async function GET(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^\d{5,40}$/.test(id)) return NextResponse.json({ error: "Archivo no válido" }, { status: 400 });
  const db = createAdminSupabase();
  const r = await db.from("agent_chats").select("id").eq("tenant_id", c.tenantId).eq("direccion", "entrante").in("texto", [`[imagen:${id}]`, `[documento:${id}]`]).limit(1);
  if (r.error || !r.data?.length) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const token = await tokenDeNegocio(db, c.tenantId), version = process.env.WHATSAPP_API_VERSION ?? "";
  try {
    // Meta pide un User-Agent para entregar los adjuntos.
    const cabeceras = { Authorization: `Bearer ${token}`, "User-Agent": "re-booking/1.0" };
    const datos = await fetch(`https://graph.facebook.com/${version}/${id}`, { headers: cabeceras, signal: AbortSignal.timeout(8000) });
    if (!datos.ok) return noDisponible(`datos-${datos.status}`);
    const url: unknown = ((await datos.json()) as { url?: unknown })?.url;
    if (!urlDeMetaPermitida(url)) return noDisponible("direccion");
    const f = await fetch(url, { headers: cabeceras, redirect: "follow", signal: AbortSignal.timeout(15000) }); // en un salto a otro dominio, fetch quita solo el token
    if (!f.ok) return noDisponible(`descarga-${f.status}`);
    const tipo = f.headers.get("content-type") ?? "application/octet-stream";
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(tipo)) return NextResponse.json({ error: "Tipo de archivo no permitido" }, { status: 415 });
    return new NextResponse(await f.arrayBuffer(), { headers: { "Content-Type": tipo, "Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" } });
  } catch { return NextResponse.json({ error: "No se pudo cargar el archivo" }, { status: 502 }); }
}
