import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, getCallerForView } from "@/lib/supabase/server";
import { esRolOti } from "@/lib/oti/ia/herramientas";
import { anotarNoEntendida, anotarPregunta, leerConfig, usoDelMes } from "@/lib/oti/ia/uso";
import { hayLlave, preguntarAOti } from "@/lib/oti/ia/servidor";
import type { Turno } from "@/lib/oti/ia/motor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Oti inteligente. El negocio y el rol salen de la sesión. Consultar es directo; lo que cambia algo queda como propuesta en oti_acciones y
// solo se ejecuta en /api/oti/ia/accion cuando la persona dice que sí. Si está apagado, sin tope o falla: { ok: false } y Oti sigue con sus reglas.
async function quien() {
  const c = await getCallerForView();
  if (!c.userId || !esRolOti(c.role) || !c.tenantId || c.tenantId === "ALL") return null;
  return { userId: c.userId, rol: c.role, tenantId: c.tenantId };
}

export async function GET() {
  const q = await quien();
  if (!q) return NextResponse.json({ activa: false });
  const cfg = await leerConfig(createAdminSupabase(), q.tenantId);
  return NextResponse.json({ activa: cfg.activa && hayLlave() });
}

export async function POST(req: NextRequest) {
  const q = await quien();
  if (!q) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const texto = typeof body?.texto === "string" ? body.texto.trim().slice(0, 600) : "";
  if (!texto) return NextResponse.json({ error: "Escribe qué necesitas." }, { status: 400 });
  const historial: Turno[] = (Array.isArray(body?.historial) ? body.historial : []).slice(-12)
    .filter((t: any) => (t?.de === "yo" || t?.de === "oti") && typeof t?.texto === "string").map((t: any) => ({ de: t.de, texto: t.texto.slice(0, 700) }));

  const sb = createAdminSupabase();
  const cfg = await leerConfig(sb, q.tenantId);
  if (!cfg.activa) return NextResponse.json({ ok: false, motivo: "apagada" });
  if (!hayLlave()) return NextResponse.json({ ok: false, motivo: "sin_llave" });
  const uso = await usoDelMes(sb, q.tenantId);
  if (!uso) return NextResponse.json({ ok: false, motivo: "falla" }); // si no se puede contar, no se gasta
  if (uso.tokens >= cfg.tope) return NextResponse.json({ ok: false, motivo: "sin_cupo" });

  await anotarPregunta(sb, q.tenantId);
  let r: Awaited<ReturnType<typeof preguntarAOti>> = null;
  try { r = await preguntarAOti({ sb, ...q, texto, historial }); } catch (e) { console.error("[oti ia]", e); }
  if (!r) return NextResponse.json({ ok: false, motivo: "falla" });
  if (r.noPudo) await anotarNoEntendida(sb, { tenantId: q.tenantId, rol: q.rol, texto: r.noPudo, pagina: body?.pagina });

  const propuestas: any[] = [];
  if (r.propuestas.length) {
    // Una propuesta nueva reemplaza las que quedaron sin responder: nunca se confirma algo viejo por error.
    await sb.from("oti_acciones").update({ estado: "reemplazada", resuelta_at: new Date().toISOString() }).eq("user_id", q.userId).eq("tenant_id", q.tenantId).eq("estado", "pendiente");
    for (const p of r.propuestas) {
      const { data, error } = await sb.from("oti_acciones").insert({ tenant_id: q.tenantId, user_id: q.userId, rol: q.rol, herramienta: p.herramienta, titulo: p.titulo, datos: p.datos }).select("id").single();
      if (error || !data) { console.error("[oti ia] propuesta:", error?.message); continue; }
      propuestas.push({ id: data.id, titulo: p.titulo, detalle: p.detalle, avisos: p.avisos, riesgo: p.riesgo, boton: p.boton });
    }
    if (!propuestas.length) return NextResponse.json({ ok: false, motivo: "falla" });
  }
  return NextResponse.json({ ok: true, texto: r.texto, propuestas, noPudo: !!r.noPudo });
}
