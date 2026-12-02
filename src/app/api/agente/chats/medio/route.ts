import { tokenDeNegocio } from "@/lib/agente/token-meta";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { contextoChats } from "@/lib/agente/chats-acceso";

// Muestra la foto o documento (comprobante) que mandó un cliente. Solo administración y solo si ese archivo pertenece a una conversación del negocio.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^\d{5,40}$/.test(id)) return NextResponse.json({ error: "Archivo no válido" }, { status: 400 });
  const db = createAdminSupabase();
  const r = await db.from("agent_chats").select("id").eq("tenant_id", c.tenantId).eq("direccion", "entrante").in("texto", [`[imagen:${id}]`, `[documento:${id}]`]).limit(1);
  if (r.error || !r.data?.length) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const token = await tokenDeNegocio(db, c.tenantId), version = process.env.WHATSAPP_API_VERSION ?? "";
  try {
    const info: any = await fetch(`https://graph.facebook.com/${version}/${id}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }).then((x) => (x.ok ? x.json() : null));
    const url = typeof info?.url === "string" ? info.url : "";
    if (!/^https:\/\/[a-z0-9.-]+\.(?:fbcdn\.net|facebook\.com|whatsapp\.net)\//i.test(url)) return NextResponse.json({ error: "El archivo ya no está disponible" }, { status: 404 });
    const f = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(15000) });
    if (!f.ok) return NextResponse.json({ error: "El archivo ya no está disponible" }, { status: 404 });
    const tipo = f.headers.get("content-type") ?? "application/octet-stream";
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(tipo)) return NextResponse.json({ error: "Tipo de archivo no permitido" }, { status: 415 });
    return new NextResponse(await f.arrayBuffer(), { headers: { "Content-Type": tipo, "Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" } });
  } catch { return NextResponse.json({ error: "No se pudo cargar el archivo" }, { status: 502 }); }
}
