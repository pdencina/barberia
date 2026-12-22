import { NextRequest, NextResponse } from "next/server";
import { avisarNegocio, errorBase, esUuid, exigirAsesor, guardarMensaje, leerMensaje, mal, mensajesDe } from "@/lib/asesoria/servidor";
import { ETAPAS } from "@/lib/asesoria/logica";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

export async function GET(req: NextRequest, { params }: P) {
  const g = await exigirAsesor();
  if (!g.ok) return g.response;
  if (!esUuid(params.id)) return mal("No encontrado", 404);
  const { data: caso, error } = await g.db.from("advisory_cases").select("id, topic, status, advisor_unread").eq("id", params.id).maybeSingle();
  if (error) return errorBase(error, "caso asesor");
  if (!caso) return mal("No encontrado", 404);
  try {
    const mensajes = await mensajesDe(g.db, caso.id, Number(new URL(req.url).searchParams.get("desde")) || 0);
    if (caso.advisor_unread > 0) await g.db.from("advisory_cases").update({ advisor_unread: 0 }).eq("id", caso.id);
    return NextResponse.json({ caso, mensajes });
  } catch (e) { return errorBase(e, "mensajes asesor"); }
}

export async function POST(req: NextRequest, { params }: P) {
  const g = await exigirAsesor();
  if (!g.ok) return g.response;
  if (!esUuid(params.id)) return mal("No encontrado", 404);
  const { data: caso } = await g.db.from("advisory_cases").select("id, tenant_id, created_by").eq("id", params.id).maybeSingle();
  if (!caso) return mal("No encontrado", 404);
  const m = await leerMensaje(req);
  if (!m.ok) return mal(m.error);
  try {
    const r = await guardarMensaje(g.db, { casoId: caso.id, de: "asesor", userId: g.asesor.user_id, nombre: g.asesor.display_name, texto: m.texto, archivo: m.archivo });
    if (r.sinLeerAntes === 0) {
      await avisarNegocio(g.db, { tenantId: caso.tenant_id, userId: caso.created_by, titulo: "Respondieron tu consulta", texto: `${g.asesor.display_name} te escribió en Asesoría.`, url: `/dashboard/asesoria?consulta=${caso.id}`, correo: true });
    }
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) { return errorBase(e, "enviar asesor"); }
}

// Cerrar o reabrir, tomar la consulta, y seguimiento privado del negocio (etapa y notas).
export async function PATCH(req: NextRequest, { params }: P) {
  const g = await exigirAsesor();
  if (!g.ok) return g.response;
  if (!esUuid(params.id)) return mal("No encontrado", 404);
  const b = await req.json().catch(() => null);
  const { data: caso } = await g.db.from("advisory_cases").select("id, tenant_id").eq("id", params.id).maybeSingle();
  if (!caso) return mal("No encontrado", 404);

  const cambio: Record<string, unknown> = {};
  if (b?.status === "abierta" || b?.status === "cerrada") cambio.status = b.status;
  if (b?.tomar === true) cambio.advisor_id = g.asesor.user_id;
  if (Object.keys(cambio).length) {
    const { error } = await g.db.from("advisory_cases").update(cambio).eq("id", caso.id);
    if (error) return errorBase(error, "cambiar caso");
  }
  const lead: Record<string, unknown> = {};
  if (typeof b?.stage === "string") {
    if (!Object.prototype.hasOwnProperty.call(ETAPAS, b.stage)) return mal("Etapa no válida.");
    lead.stage = b.stage;
  }
  if (typeof b?.notes === "string") lead.notes = b.notes.slice(0, 4000);
  if (Object.keys(lead).length) {
    const { error } = await g.db.from("advisory_leads").upsert({ tenant_id: caso.tenant_id, ...lead, updated_by: g.asesor.user_id, updated_at: new Date().toISOString() });
    if (error) return errorBase(error, "seguimiento");
  }
  return NextResponse.json({ ok: true });
}
