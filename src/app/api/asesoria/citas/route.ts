import { NextRequest, NextResponse } from "next/server";
import { avisarAsesores, avisarNegocio, errorBase, esUuid, exigirNegocio, guardarMensaje, horasPorAsesor, mal } from "@/lib/asesoria/servidor";
import { MINUTOS, TEMAS, fechaLarga, validarFicha } from "@/lib/asesoria/logica";

export const dynamic = "force-dynamic";

// Reserva los 20 minutos gratis. La ficha previa es obligatoria: es lo que el consultor lee antes de la reunión.
export async function POST(req: NextRequest) {
  const g = await exigirNegocio();
  if (!g.ok) return g.response;
  const b = await req.json().catch(() => null);
  if (!(TEMAS as readonly string[]).includes(b?.topic)) return mal("Elige un tema.");
  const f = validarFicha(b?.ficha);
  if (!f.ok) return mal(f.error);
  const telefono = typeof b?.phone === "string" ? b.phone.trim().slice(0, 30) : "";
  if (b?.mode !== "video" && b?.mode !== "telefono") return mal("Elige videollamada o teléfono.");
  if (telefono.replace(/\D/g, "").length < 8) return mal("Escribe un teléfono para contactarte.");
  const inicio = typeof b?.starts_at === "string" ? Date.parse(b.starts_at) : NaN;
  if (!Number.isFinite(inicio)) return mal("Elige una hora.");
  const iso = new Date(inicio).toISOString();

  const { data: pendiente, error: eP } = await g.db.from("advisory_meetings").select("id").eq("tenant_id", g.tenantId).eq("status", "agendada").gt("ends_at", new Date().toISOString()).limit(1);
  if (eP) return errorBase(eP, "pendiente");
  if (pendiente?.length) return mal("Ya tienes una reunión agendada. Cuando pase, o si la cancelas, puedes pedir otra.", 409);

  let casoPrevio: { id: string; advisor_id: string | null } | null = null;
  if (b?.case_id) {
    if (!esUuid(b.case_id)) return mal("No encontrado", 404);
    casoPrevio = (await g.db.from("advisory_cases").select("id, advisor_id").eq("id", b.case_id).eq("tenant_id", g.tenantId).maybeSingle()).data as any;
    if (!casoPrevio) return mal("No encontrado", 404);
  }

  let casoNuevo: string | null = null;
  try {
    // Consultores libres a esa hora: primero quien ya lleva la consulta, después el que tenga más espacio.
    const libres = Array.from((await horasPorAsesor(g.db)).entries()).filter(([, h]) => h.includes(iso))
      .sort((x, y) => Number(y[0] === casoPrevio?.advisor_id) - Number(x[0] === casoPrevio?.advisor_id) || y[1].length - x[1].length).map(([id]) => id);
    if (!libres.length) return mal("Esa hora ya no está disponible. Elige otra.", 409);

    let casoId = casoPrevio?.id;
    if (!casoId) {
      const { data, error } = await g.db.from("advisory_cases").insert({ tenant_id: g.tenantId, created_by: g.userId, topic: b.topic }).select("id").single();
      if (error) throw error;
      casoId = casoNuevo = data.id as string;
    }
    const { data: asesores } = await g.db.from("advisors").select("user_id, meeting_link").in("user_id", libres);
    let cita: { id: string; advisor_id: string } | null = null;
    for (const id of libres) {
      const { data, error } = await g.db.from("advisory_meetings").insert({
        case_id: casoId, tenant_id: g.tenantId, advisor_id: id, starts_at: iso, ends_at: new Date(inicio + MINUTOS * 60_000).toISOString(),
        mode: b.mode, phone: telefono, link: b.mode === "video" ? (asesores as any[])?.find((a) => a.user_id === id)?.meeting_link || null : null, intake: { ...f.ficha, tema: b.topic },
      }).select("id, advisor_id").single();
      if (!error) { cita = data as any; break; }
      if (error.code !== "23505") throw error;   // 23505: alguien tomó esa hora recién; se prueba con el siguiente
    }
    if (!cita) {
      if (casoNuevo) await g.db.from("advisory_cases").delete().eq("id", casoNuevo);
      return mal("Esa hora se acaba de ocupar. Elige otra.", 409);
    }
    const citaId = cita.id, asesorId = cita.advisor_id;
    casoNuevo = null;   // desde aquí la reunión existe: un fallo del chat o de los avisos no la deshace
    await g.db.from("advisory_cases").update({ advisor_id: asesorId, status: "abierta" }).eq("id", casoId);

    const [{ data: yo }, { data: negocio }] = await Promise.all([
      g.db.from("profiles").select("name").eq("id", g.userId).maybeSingle(),
      g.db.from("tenants").select("name").eq("id", g.tenantId).maybeSingle(),
    ]);
    const cuando = fechaLarga(iso);
    try {
      await guardarMensaje(g.db, { casoId, de: "negocio", userId: g.userId, nombre: yo?.name || "", texto: f.ficha.necesidad });
      await guardarMensaje(g.db, { casoId, de: "sistema", userId: null, nombre: "", texto: `Reunión agendada: ${cuando}` });
    } catch (e) { console.error("[asesoria] mensaje de la cita:", e); }
    await avisarAsesores(g.db, { asesorId, titulo: `Nueva reunión con ${negocio?.name || "un negocio"}`, texto: `${cuando}. La ficha ya está lista para revisar.`, url: "/asesor/agenda", correo: true });
    await avisarNegocio(g.db, { tenantId: g.tenantId, userId: g.userId, titulo: "Tu asesoría quedó agendada", texto: `${cuando} (hora de Chile). Dura 20 minutos y no tiene costo. Puedes enviar documentos por el chat antes de la reunión.`, url: `/dashboard/asesoria?consulta=${casoId}`, correo: true });
    return NextResponse.json({ id: citaId, case_id: casoId }, { status: 201 });
  } catch (e) {
    if (casoNuevo) await g.db.from("advisory_cases").delete().eq("id", casoNuevo);
    return errorBase(e, "reservar");
  }
}

// El negocio cancela su reunión (antes de que empiece).
export async function PATCH(req: NextRequest) {
  const g = await exigirNegocio();
  if (!g.ok) return g.response;
  const b = await req.json().catch(() => null);
  if (!esUuid(b?.id)) return mal("No encontrado", 404);
  const { data, error } = await g.db.from("advisory_meetings").update({ status: "cancelada" })
    .eq("id", b.id).eq("tenant_id", g.tenantId).eq("status", "agendada").gt("starts_at", new Date().toISOString()).select("case_id, advisor_id, starts_at, tenant:tenants(name)").maybeSingle();
  if (error) return errorBase(error, "cancelar");
  if (!data) return mal("Esa reunión ya no se puede cancelar.", 409);
  const c = data as any;
  try { await guardarMensaje(g.db, { casoId: c.case_id, de: "sistema", userId: null, nombre: "", texto: `El negocio canceló la reunión del ${fechaLarga(c.starts_at)}` }); } catch (e) { console.error("[asesoria] mensaje de cancelación:", e); }
  await avisarAsesores(g.db, { asesorId: c.advisor_id, titulo: `${c.tenant?.name || "Un negocio"} canceló su reunión`, texto: fechaLarga(c.starts_at), url: "/asesor/agenda", correo: true });
  return NextResponse.json({ ok: true });
}
