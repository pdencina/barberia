import { NextRequest, NextResponse } from "next/server";
import { avisarAsesores, errorBase, exigirNegocio, guardarMensaje, hayAlguienEnLinea, mal } from "@/lib/asesoria/servidor";
import { TEMAS } from "@/lib/asesoria/logica";

export const dynamic = "force-dynamic";

const CITA = "id, case_id, starts_at, mode, phone, link, status, asesor:advisors(display_name)";

// Consultas y reuniones del negocio.
export async function GET() {
  const g = await exigirNegocio();
  if (!g.ok) return g.response;
  const [c, m, enLinea] = await Promise.all([
    g.db.from("advisory_cases").select("id, topic, status, last_message, last_message_at, tenant_unread, asesor:advisors(display_name)").eq("tenant_id", g.tenantId).order("last_message_at", { ascending: false }).limit(100),
    g.db.from("advisory_meetings").select(CITA).eq("tenant_id", g.tenantId).order("starts_at", { ascending: false }).limit(50),
    hayAlguienEnLinea(g.db),
  ]);
  if (c.error || m.error) return errorBase(c.error || m.error, "GET");
  return NextResponse.json({ consultas: c.data, citas: m.data, enLinea });
}

// Consulta nueva por chat.
export async function POST(req: NextRequest) {
  const g = await exigirNegocio();
  if (!g.ok) return g.response;
  const b = await req.json().catch(() => null);
  const texto = typeof b?.body === "string" ? b.body.trim().slice(0, 4000) : "";
  if (!(TEMAS as readonly string[]).includes(b?.topic)) return mal("Elige un tema.");
  if (texto.length < 5) return mal("Escribe tu consulta.");
  const { count } = await g.db.from("advisory_cases").select("id", { count: "exact", head: true }).eq("tenant_id", g.tenantId).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  if ((count || 0) >= 10) return mal("Ya abriste varias consultas hoy. Sigue en una de ellas.", 429);

  const [{ data: yo }, { data: negocio }] = await Promise.all([
    g.db.from("profiles").select("name").eq("id", g.userId).maybeSingle(),
    g.db.from("tenants").select("name").eq("id", g.tenantId).maybeSingle(),
  ]);
  const { data: caso, error } = await g.db.from("advisory_cases").insert({ tenant_id: g.tenantId, created_by: g.userId, topic: b.topic }).select("id").single();
  if (error) return errorBase(error, "POST");
  try {
    await guardarMensaje(g.db, { casoId: caso.id, de: "negocio", userId: g.userId, nombre: yo?.name || "", texto });
  } catch (e) {
    await g.db.from("advisory_cases").delete().eq("id", caso.id);
    return errorBase(e, "POST mensaje");
  }
  await avisarAsesores(g.db, { titulo: `Nueva consulta de ${negocio?.name || "un negocio"}`, texto: b.topic, url: `/asesor?consulta=${caso.id}`, correo: true });
  return NextResponse.json({ id: caso.id, enLinea: await hayAlguienEnLinea(g.db) }, { status: 201 });
}
