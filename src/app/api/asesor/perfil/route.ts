import { NextRequest, NextResponse } from "next/server";
import { errorBase, exigirAsesor, mal } from "@/lib/asesoria/servidor";
import { enChile, enlaceValido, validarTramos } from "@/lib/asesoria/logica";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await exigirAsesor();
  if (!g.ok) return g.response;
  const id = g.asesor.user_id;
  const [h, d] = await Promise.all([
    g.db.from("advisor_hours").select("weekday, start_time, end_time").eq("advisor_id", id).order("weekday").order("start_time"),
    g.db.from("advisor_days_off").select("day").eq("advisor_id", id).gte("day", enChile(Date.now()).dia).order("day"),
  ]);
  if (h.error || d.error) return errorBase(h.error || d.error, "perfil");
  return NextResponse.json({ tramos: h.data, diasLibres: (d.data as any[]).map((x) => x.day), enlace: g.asesor.meeting_link || "" });
}

// Cada consultor cambia solo lo suyo.
export async function PUT(req: NextRequest) {
  const g = await exigirAsesor();
  if (!g.ok) return g.response;
  const id = g.asesor.user_id;
  const b = await req.json().catch(() => null);

  if (typeof b?.disponible === "boolean") {
    const { error } = await g.db.from("advisors").update({ available: b.disponible }).eq("user_id", id);
    return error ? errorBase(error, "disponible") : NextResponse.json({ ok: true });
  }

  const v = validarTramos(b?.tramos);
  if (!v.ok) return mal(v.error);
  const dias: string[] = Array.isArray(b?.diasLibres) ? Array.from(new Set<string>(b.diasLibres)) : [];
  if (dias.length > 120 || dias.some((d) => typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)))) return mal("Hay un día libre no válido.");
  const enlace = typeof b?.enlace === "string" ? b.enlace.trim() : "";
  if (enlace && !enlaceValido(enlace)) return mal("El enlace debe empezar con https://");

  const { error: e1 } = await g.db.from("advisors").update({ meeting_link: enlace || null }).eq("user_id", id);
  if (e1) return errorBase(e1, "enlace perfil");
  // Primero se agrega lo nuevo y después se borra lo anterior: si algo falla, nunca queda sin horario.
  const { data: antes, error: e2 } = await g.db.from("advisor_hours").select("id").eq("advisor_id", id);
  if (e2) return errorBase(e2, "horario");
  if (v.tramos.length) {
    const { error } = await g.db.from("advisor_hours").insert(v.tramos.map((t) => ({ ...t, advisor_id: id })));
    if (error) return errorBase(error, "horario nuevo");
  }
  if (antes?.length) {
    const { error } = await g.db.from("advisor_hours").delete().in("id", antes.map((x: any) => x.id));
    if (error) return errorBase(error, "horario anterior");
  }
  const { error: e3 } = await g.db.from("advisor_days_off").delete().eq("advisor_id", id);
  if (e3) return errorBase(e3, "días libres");
  if (dias.length) {
    const { error } = await g.db.from("advisor_days_off").insert(dias.map((day) => ({ advisor_id: id, day })));
    if (error) return errorBase(error, "días libres nuevos");
  }
  return NextResponse.json({ ok: true });
}
