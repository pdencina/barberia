import { NextRequest, NextResponse } from "next/server";
import { avisarAsesores, errorBase, esUuid, exigirNegocio, guardarMensaje, hayAlguienEnLinea, leerMensaje, mal, mensajesDe } from "@/lib/asesoria/servidor";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

// Mensajes de una consulta del propio negocio. Abrirla la deja leída.
export async function GET(req: NextRequest, { params }: P) {
  const g = await exigirNegocio();
  if (!g.ok) return g.response;
  if (!esUuid(params.id)) return mal("No encontrado", 404);
  const { data: caso, error } = await g.db.from("advisory_cases").select("id, topic, status, tenant_unread, asesor:advisors(display_name)").eq("id", params.id).eq("tenant_id", g.tenantId).maybeSingle();
  if (error) return errorBase(error, "caso");
  if (!caso) return mal("No encontrado", 404);
  try {
    const mensajes = await mensajesDe(g.db, caso.id, Number(new URL(req.url).searchParams.get("desde")) || 0);
    if (caso.tenant_unread > 0) await g.db.from("advisory_cases").update({ tenant_unread: 0 }).eq("id", caso.id);
    return NextResponse.json({ caso, mensajes, enLinea: await hayAlguienEnLinea(g.db) });
  } catch (e) { return errorBase(e, "mensajes"); }
}

export async function POST(req: NextRequest, { params }: P) {
  const g = await exigirNegocio();
  if (!g.ok) return g.response;
  if (!esUuid(params.id)) return mal("No encontrado", 404);
  const { data: caso } = await g.db.from("advisory_cases").select("id, advisor_id, tenant:tenants(name)").eq("id", params.id).eq("tenant_id", g.tenantId).maybeSingle();
  if (!caso) return mal("No encontrado", 404);
  const m = await leerMensaje(req);
  if (!m.ok) return mal(m.error);
  const { data: yo } = await g.db.from("profiles").select("name").eq("id", g.userId).maybeSingle();
  try {
    const r = await guardarMensaje(g.db, { casoId: caso.id, de: "negocio", userId: g.userId, nombre: yo?.name || "", texto: m.texto, archivo: m.archivo });
    // Un aviso por tanda: si ya había mensajes sin leer, no se vuelve a avisar.
    if (r.sinLeerAntes === 0) {
      await avisarAsesores(g.db, { asesorId: caso.advisor_id, titulo: `Mensaje de ${(caso as any).tenant?.name || "un negocio"}`, texto: "Tienes un mensaje nuevo en el chat.", url: `/asesor?consulta=${caso.id}`, correo: !(await hayAlguienEnLinea(g.db)) });
    }
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) { return errorBase(e, "enviar"); }
}
