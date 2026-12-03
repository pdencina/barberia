import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCallerForView } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/accounting";
import { esDeCampana, metricasCampana, type CampanaRef, type EventoReserva, type CitaCampana } from "@/lib/campana-metricas";

// Métricas de las campañas guardadas del negocio (solo admin; migraciones 112, 205 y 206). El negocio sale de la sesión.
// Sin ?id: resumen de cada campaña para las tarjetas. Con ?id: detalle completo de una.
export async function GET(req: NextRequest) {
  const c = await getCallerForView();
  if (!c.userId || (c.role !== "admin" && c.role !== "super_admin") || !c.tenantId || c.tenantId === "ALL") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const sp = new URL(req.url).searchParams;
  const days = Math.min(365, Math.max(7, Number(sp.get("days")) || 30));
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const supabase = createAdminSupabase();

  const { data: t } = await supabase.from("tenants").select("ad_campaigns").eq("id", c.tenantId).maybeSingle();
  const lista: (CampanaRef & { id: string; name: string; medium: string })[] = Array.isArray((t as any)?.ad_campaigns) ? (t as any).ad_campaigns : [];
  const id = sp.get("id");
  const elegidas = id ? lista.filter((x) => x.id === id) : lista;
  if (id && !elegidas.length) return NextResponse.json({ error: "Campaña no encontrada" }, { status: 404 });

  let eventos: EventoReserva[] = [];
  let faltaMigracion = false;
  try {
    eventos = await fetchAllRows<EventoReserva>(() =>
      supabase.from("booking_events").select("visit_id, campaign, campaign_id, type, label, value, device, browser, city, created_at").eq("tenant_id", c.tenantId!).gte("created_at", `${since}T00:00:00`),
    );
  } catch { faltaMigracion = true; }
  let citas: CitaCampana[] = [];
  try {
    citas = await fetchAllRows<CitaCampana>(() =>
      supabase.from("appointments").select("status, client_id, ad_attribution, date").eq("tenant_id", c.tenantId!).not("ad_attribution", "is", null).gte("date", since),
    );
  } catch {}
  let clientes: { first_ad_attribution: Record<string, string> | null }[] = [];
  try {
    clientes = await fetchAllRows<any>(() =>
      supabase.from("clients").select("first_ad_attribution").eq("tenant_id", c.tenantId!).not("first_ad_attribution", "is", null).gte("created_at", `${since}T00:00:00`),
    );
  } catch {}

  const calcular = (camp: CampanaRef) => metricasCampana(
    eventos.filter((e) => esDeCampana(camp, e.campaign, e.campaign_id)),
    citas.filter((x) => esDeCampana(camp, x.ad_attribution?.utm_campaign, x.ad_attribution?.utm_id)),
    clientes.filter((x) => esDeCampana(camp, x.first_ad_attribution?.utm_campaign, x.first_ad_attribution?.utm_id)).length,
  );

  if (id) {
    const camp = elegidas[0];
    return NextResponse.json({ days, faltaMigracion, campana: camp, metricas: calcular(camp) });
  }
  return NextResponse.json({
    days, faltaMigracion,
    campanas: elegidas.map((camp) => {
      const m = calcular(camp);
      return { id: camp.id, visitas: m.visitas, reservas: m.reservas, clientesNuevos: m.clientesNuevos, atendidas: m.atendidas, conversion: m.conversion, tiempoPromedio: m.tiempoPromedio, porDia: m.porDia };
    }),
  });
}
