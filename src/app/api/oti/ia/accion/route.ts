import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCallerForView } from "@/lib/supabase/server";
import { esRolOti } from "@/lib/oti/ia/herramientas";
import { deshacer, ejecutar, type Quien } from "@/lib/oti/ia/acciones";
import { leerConfig } from "@/lib/oti/ia/uso";
import { rutasReales } from "@/lib/oti/ia/servidor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const VIGENCIA_MS = 20 * 60_000, PLAZO_DESHACER_MS = 24 * 3600_000;

// El «sí», el «no» y el «deshacer» de una propuesta de Oti. Solo quien la pidió, en su negocio, con el mismo rol. El navegador manda solo el id:
// qué se hace sale de lo guardado. Cada propuesta se ejecuta UNA vez (se reserva antes de empezar).
export async function POST(req: NextRequest) {
  const c = await getCallerForView();
  if (!c.userId || !esRolOti(c.role) || !c.tenantId || c.tenantId === "ALL") return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body?.id || ""), que = body?.accion;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["confirmar", "cancelar", "deshacer"].includes(que)) return NextResponse.json({ error: "Pedido no válido" }, { status: 400 });

  const sb = createAdminSupabase(), ahora = new Date().toISOString();
  if (que === "confirmar" && !(await leerConfig(sb, c.tenantId)).activa) return NextResponse.json({ error: "Oti inteligente está apagado." }, { status: 409 });
  const tomar = async (de: string, a: string, desdeIso: string, campo: string) => {
    const { data } = await sb.from("oti_acciones").update({ estado: a, resuelta_at: ahora }).eq("id", id).eq("user_id", c.userId as string).eq("tenant_id", c.tenantId as string).eq("rol", c.role as string)
      .eq("estado", de).gte(campo, desdeIso).select("id, herramienta, titulo, datos, previo").maybeSingle();
    return data as any;
  };
  const cerrar = (x: Record<string, unknown>) => sb.from("oti_acciones").update(x).eq("id", id);
  const q: Quien = { sb, tenantId: c.tenantId, userId: c.userId, rol: c.role, rutas: rutasReales };
  const auditar = async (accion: string, a: any, extra: Record<string, unknown>) => {
    const { data: yo } = await sb.from("profiles").select("name").eq("id", c.userId as string).maybeSingle();
    const { error } = await sb.from("audit_log").insert({ action: accion, entity_type: a.datos?.citaId || extra.citaId ? "appointment" : "profile", entity_id: a.datos?.citaId || extra.citaId || a.datos?.barberId || a.datos?.barberIds?.[0] || c.userId, user_id: c.userId, user_name: (yo as any)?.name || "Usuario", reversible: false, description: `Oti: ${accion.endsWith("deshecho") ? "deshizo «" + a.titulo + "»" : a.titulo}`, metadata: { tenantId: c.tenantId, accionId: id, ...extra } });
    if (error) console.error("[oti ia] auditoría:", error.message);
  };

  if (que === "cancelar") { await tomar("pendiente", "cancelada", "1970-01-01", "created_at"); return NextResponse.json({ ok: true, texto: "Listo, no hice nada." }); }

  if (que === "confirmar") {
    const a = await tomar("pendiente", "en_curso", new Date(Date.now() - VIGENCIA_MS).toISOString(), "created_at");
    if (!a) return NextResponse.json({ error: "Esa propuesta ya se usó o venció. Pídemelo de nuevo." }, { status: 409 });
    let r: Awaited<ReturnType<typeof ejecutar>>;
    try { r = await ejecutar(q, a); } catch (e) { console.error("[oti ia] ejecutar:", e); r = { ok: false, error: "Algo falló a mitad de camino. Revisa el Calendario antes de repetirlo." }; }
    await cerrar({ estado: r.ok ? "hecha" : "fallida", previo: r.previo ?? null });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
    await auditar(`oti_ia_${a.herramienta}`, a, { datos: a.datos, previo: r.previo, citaId: r.previo?.citaId });
    return NextResponse.json({ ok: true, texto: r.texto, seDeshace: r.seDeshace, evento: r.evento });
  }

  const a = await tomar("hecha", "en_curso", new Date(Date.now() - PLAZO_DESHACER_MS).toISOString(), "resuelta_at");
  if (!a) return NextResponse.json({ error: "Eso ya no se puede deshacer desde aquí." }, { status: 409 });
  let r: { ok: boolean; texto: string };
  try { r = await deshacer(q, a); } catch (e) { console.error("[oti ia] deshacer:", e); r = { ok: false, texto: "No pude deshacerlo. Revisa el Calendario." }; }
  await cerrar({ estado: r.ok ? "deshecha" : "hecha" });
  if (!r.ok) return NextResponse.json({ error: r.texto }, { status: 409 });
  await auditar("oti_ia_deshecho", a, { previo: a.previo, citaId: a.previo?.citaId });
  return NextResponse.json({ ok: true, texto: r.texto });
}
