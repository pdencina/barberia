import { NextRequest, NextResponse } from "next/server";
import { avisarNegocio, errorBase, esUuid, exigirAsesor, guardarMensaje, mal } from "@/lib/asesoria/servidor";
import { enlaceValido, fechaLarga } from "@/lib/asesoria/logica";

export const dynamic = "force-dynamic";

// El consultor marca cómo terminó la reunión, la cancela o cambia el enlace de la videollamada.
export async function PATCH(req: NextRequest) {
  const g = await exigirAsesor();
  if (!g.ok) return g.response;
  const b = await req.json().catch(() => null);
  if (!esUuid(b?.id)) return mal("No encontrado", 404);
  const { data, error } = await g.db.from("advisory_meetings").select("id, case_id, tenant_id, starts_at, status, case:advisory_cases(created_by)").eq("id", b.id).maybeSingle();
  if (error) return errorBase(error, "cita");
  const cita = data as any;
  if (!cita) return mal("No encontrado", 404);

  if (b.link !== undefined) {
    if (cita.status !== "agendada") return mal("Esa reunión ya terminó.", 409);
    if (!enlaceValido(b.link)) return mal("El enlace debe empezar con https://");
    const { error: e } = await g.db.from("advisory_meetings").update({ link: b.link }).eq("id", cita.id);
    if (e) return errorBase(e, "enlace");
    await avisarNegocio(g.db, { tenantId: cita.tenant_id, userId: cita.case?.created_by, titulo: "Ya está el enlace de tu asesoría", texto: `Reunión del ${fechaLarga(cita.starts_at)}.`, url: `/dashboard/asesoria?consulta=${cita.case_id}` });
    return NextResponse.json({ ok: true });
  }

  const paso = Date.parse(cita.starts_at) <= Date.now();
  if (b.status === "cancelada") {
    if (cita.status !== "agendada") return mal("Esa reunión ya no se puede cancelar.", 409);
  } else if (b.status === "realizada" || b.status === "no_asistio") {
    if (!paso) return mal("La reunión todavía no empieza.", 409);
    if (cita.status === "cancelada") return mal("Esa reunión fue cancelada.", 409);
  } else return mal("Estado no válido.");
  const { data: ok, error: e } = await g.db.from("advisory_meetings").update({ status: b.status }).eq("id", cita.id).eq("status", cita.status).select("id");
  if (e) return errorBase(e, "estado cita");
  if (!ok?.length) return mal("La reunión cambió recién. Actualiza la página.", 409);
  if (b.status === "cancelada") {
    const texto = `Tuvimos que cancelar la reunión del ${fechaLarga(cita.starts_at)}. Puedes elegir otra hora.`;
    try { await guardarMensaje(g.db, { casoId: cita.case_id, de: "sistema", userId: null, nombre: "", texto }); } catch (x) { console.error("[asesoria] mensaje de cancelación:", x); }
    await avisarNegocio(g.db, { tenantId: cita.tenant_id, userId: cita.case?.created_by, titulo: "Se canceló tu asesoría", texto, url: `/dashboard/asesoria?consulta=${cita.case_id}`, correo: true });
  }
  return NextResponse.json({ ok: true });
}
