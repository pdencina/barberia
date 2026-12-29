import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, requireRole } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/accounting";
import { contextoChats } from "@/lib/agente/chats-acceso";
import { resumirEmbudo, TIPO_SEGUIMIENTO, type CitaFila, type ClienteFila, type EntradaFila, type VentaFila } from "@/lib/agente/embudo-anuncios";

// Resultado de cada anuncio que lleva gente al WhatsApp. Tiene montos: solo administración y siempre del negocio de la sesión.
export const dynamic = "force-dynamic";
const uno = (x: any) => (Array.isArray(x) ? x[0] : x);
const lotes = <T,>(xs: T[], n = 100) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n));

export async function GET(req: NextRequest) {
  const g = await requireRole(["admin", "super_admin"]); if (!g.ok) return g.response;
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const dias = [7, 30, 90].includes(Number(req.nextUrl.searchParams.get("dias"))) ? Number(req.nextUrl.searchParams.get("dias")) : 30;
  const db = createAdminSupabase(), desde = new Date(Date.now() - dias * 86400000).toISOString();
  try {
    const entradas = await fetchAllRows<EntradaFila>(() => db.from("agent_ad_entradas").select("id,telefono,anuncio_id,titular,tipo,tema,llegada,vio_horas").eq("tenant_id", c.tenantId).gte("llegada", desde));
    if (!entradas.length) return NextResponse.json({ dias, anuncios: [], recordatorios: null });
    const colas = new Set(entradas.map((e) => e.telefono.slice(-8)));
    const clientes = (await fetchAllRows<ClienteFila>(() => db.from("clients").select("id,phone,created_at").eq("tenant_id", c.tenantId))).filter((x) => colas.has(String(x.phone ?? "").replace(/\D/g, "").slice(-8)));
    const citas: CitaFila[] = [], ventas: VentaFila[] = [];
    for (const ids of lotes(clientes.map((x) => x.id))) {
      const filas = await fetchAllRows<any>(() => db.from("appointments").select("id,client_id,status,created_at,source,services:appointment_services(service:services(name))").eq("tenant_id", c.tenantId).in("client_id", ids).gte("created_at", desde));
      for (const a of filas) citas.push({ id: a.id, client_id: a.client_id, status: a.status, created_at: a.created_at, source: a.source, servicios: (a.services ?? []).map((s: any) => String(uno(s.service)?.name ?? "").trim()).filter(Boolean) });
    }
    for (const ids of lotes(citas.map((x) => x.id))) ventas.push(...await fetchAllRows<VentaFila>(() => db.from("transactions").select("id,appointment_id,total").eq("tenant_id", c.tenantId).eq("type", "income").eq("status", "completed").in("appointment_id", ids)));
    return NextResponse.json({ dias, anuncios: resumirEmbudo(entradas.filter((e) => e.tipo !== TIPO_SEGUIMIENTO), clientes, citas, ventas), recordatorios: resumirEmbudo(entradas.filter((e) => e.tipo === TIPO_SEGUIMIENTO), clientes, citas, ventas)[0] ?? null });
  } catch (e) {
    return /agent_ad_entradas/.test(e instanceof Error ? e.message : "") ? NextResponse.json({ error: "Falta aplicar la migración 226" }, { status: 409 }) : NextResponse.json({ error: "No se pudo leer el resultado de los anuncios" }, { status: 500 });
  }
}
