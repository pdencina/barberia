import { NextResponse } from "next/server";
import { errorBase, exigirAsesor } from "@/lib/asesoria/servidor";

export const dynamic = "force-dynamic";

// Todo lo que el portal del consultor muestra. Del negocio solo se entrega el nombre y lo que él mismo escribió.
// Llamarla también marca al consultor como "en línea".
export async function GET() {
  const g = await exigirAsesor();
  if (!g.ok) return g.response;
  await g.db.from("advisors").update({ last_seen_at: new Date().toISOString() }).eq("user_id", g.asesor.user_id);
  const [c, m, l] = await Promise.all([
    g.db.from("advisory_cases").select("id, tenant_id, topic, status, advisor_id, advisor_unread, last_message, last_message_at, tenant:tenants(name), asesor:advisors(display_name), contacto:profiles!created_by(name)").order("last_message_at", { ascending: false }).limit(300),
    g.db.from("advisory_meetings").select("id, case_id, tenant_id, advisor_id, starts_at, mode, phone, link, intake, status, tenant:tenants(name), asesor:advisors(display_name)").gte("starts_at", new Date(Date.now() - 60 * 86_400_000).toISOString()).order("starts_at").limit(500),
    g.db.from("advisory_leads").select("tenant_id, stage, notes"),
  ]);
  const error = c.error || m.error || l.error;
  if (error) return errorBase(error, "portal");
  return NextResponse.json({
    yo: { id: g.asesor.user_id, nombre: g.asesor.display_name, tipo: g.asesor.kind, disponible: g.asesor.available },
    consultas: c.data, citas: m.data, seguimiento: l.data,
  });
}
