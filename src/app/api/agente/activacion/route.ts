import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, resolveTenantForRequest, isManagerLevel } from "@/lib/supabase/server";
import { GET as disponibilidadPublica } from "@/app/api/public/availability/route";
import { crearRepositorioDatosNegocio } from "@/lib/agente/datos-negocio";
import { BOTONES_SUGERIDOS, faltanNecesarios, pasosDeActivacion, rubroDe, sugeridasDeRubro } from "@/lib/agente/activacion";
import { ensayar, leerMemoria } from "@/lib/agente/ensayo";
import { negocioConArchivos } from "@/lib/agente/archivos";
import { menuDelNegocio } from "@/lib/agente/menu-propio";
import { tokensDelMes, TOPE_TOKENS_POR_DEFECTO, mesChile } from "@/lib/agente/tokens-negocio";

// Activación guiada del agente: qué está listo, ensayo sin enviar nada, y encender o apagar. Solo administración, siempre el negocio de la sesión.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function negocio(req: NextRequest) {
  const g = await isManagerLevel();
  if (!g.ok || g.role === "receptionist") return { error: NextResponse.json({ error: "Solo administración" }, { status: 403 }) };
  const { tenantId, denied } = await resolveTenantForRequest(req.nextUrl.searchParams.get("tenantId"));
  if (denied || !tenantId || tenantId === "ALL") return { error: NextResponse.json({ error: "Negocio no válido" }, { status: 400 }) };
  return { tenantId };
}

async function estado(db: any, tenantId: string) {
  const [datos, t, s, f, c] = await Promise.all([
    crearRepositorioDatosNegocio(db).datosDelNegocio(tenantId),
    db.from("tenants").select("business_category").eq("id", tenantId).maybeSingle(),
    db.from("agent_whatsapp_settings").select("enabled,phone_number_id").eq("tenant_id", tenantId).maybeSingle(),
    db.from("agent_faq_custom").select("activo,respuesta").eq("tenant_id", tenantId).limit(200),
    db.from("agent_ai_context").select("contexto,ia_activa,limite_tokens_mes").eq("tenant_id", tenantId).maybeSingle(),
  ]);
  const faq = (f.data ?? []) as any[], conectado = !!s.data?.phone_number_id;
  const pasos = pasosDeActivacion(datos, { conectado, encendido: conectado && s.data?.enabled === true, preguntas: faq.filter((x) => x.activo).length, pendientes: faq.filter((x) => !x.activo && /\[[^\]]+\]/.test(String(x.respuesta))).length, contexto: String(c.data?.contexto ?? "").length, ia: c.data?.ia_activa === true });
  return { datos, rubro: rubroDe(t.data?.business_category, datos?.servicios ?? []), pasos, conectado, encendido: conectado && s.data?.enabled === true, tope: typeof c.data?.limite_tokens_mes === "number" ? c.data.limite_tokens_mes : TOPE_TOKENS_POR_DEFECTO };
}

export async function GET(req: NextRequest) {
  const n = await negocio(req); if ("error" in n) return n.error;
  const db = createAdminSupabase();
  try {
    const [e, usados, ind] = await Promise.all([estado(db, n.tenantId), tokensDelMes(db, n.tenantId), db.from("agent_whatsapp_indicadores").select("campo,total").eq("tenant_id", n.tenantId).gte("dia", `${mesChile()}-01`)]);
    const suma = (...campos: string[]) => ((ind.data ?? []) as any[]).filter((x) => campos.includes(x.campo)).reduce((a, x) => a + (Number(x.total) || 0), 0);
    return NextResponse.json({
      pasos: e.pasos, faltan: faltanNecesarios(e.pasos).map((p) => p.clave), conectado: e.conectado, encendido: e.encendido, rubro: e.rubro,
      sugeridas: sugeridasDeRubro(e.rubro), botonesSugeridos: BOTONES_SUGERIDOS[e.rubro], tieneCurso: negocioConArchivos(e.datos?.negocio.linkReserva), menu: menuDelNegocio(e.datos).map((b) => b.titulo),
      tokens: usados === null ? null : { usados, tope: e.tope },
      resultados: { respondidos: suma("respuestas_automaticas", "consultas_disponibilidad", "respuestas_ia"), reservas: suma("reservas_cerradas"), aPersona: suma("derivadas_persona") },
    });
  } catch { return NextResponse.json({ error: "No se pudo leer" }, { status: 500 }); }
}

/** Ensayo: conversa con el agente con los datos reales. No envía, no guarda, no agenda y no gasta IA. */
export async function POST(req: NextRequest) {
  const n = await negocio(req); if ("error" in n) return n.error;
  const b = await req.json().catch(() => null);
  const boton = typeof b?.boton === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(b.boton) ? b.boton : null, texto = typeof b?.texto === "string" ? b.texto.trim().slice(0, 300) : "";
  if (!boton && !texto) return NextResponse.json({ error: "Escribe un mensaje" }, { status: 400 });
  try {
    const datos = await crearRepositorioDatosNegocio(createAdminSupabase()).datosDelNegocio(n.tenantId);
    const propios = new Set((datos?.profesionales ?? []).map((p) => p.id));
    const r = await ensayar(boton ? { boton } : { texto }, leerMemoria(b?.memoria), { datos, horasLibres: async (id, fecha, duracion) => {
      if (!propios.has(id)) return { slots: [], cerrado: true, fueraDeVentana: false }; // solo profesionales de este negocio
      const res = await disponibilidadPublica(new Request(`https://interno.invalid/api/public/availability?barberId=${encodeURIComponent(id)}&date=${fecha}&duration=${duracion}`) as any);
      if (!res.ok) throw new Error("Disponibilidad no disponible");
      const j: any = await res.json();
      return { slots: Array.isArray(j.slots) ? j.slots : [], cerrado: !!(j.closed || j.vacation || j.blocked), fueraDeVentana: !!j.outOfWindow };
    } });
    return NextResponse.json(r);
  } catch { return NextResponse.json({ error: "No se pudo probar" }, { status: 500 }); }
}

/** Encender o apagar. Encender exige WhatsApp conectado y los datos mínimos: un agente sin precios ni horario deja mal al negocio. */
export async function PATCH(req: NextRequest) {
  const n = await negocio(req); if ("error" in n) return n.error;
  const b = await req.json().catch(() => null);
  if (typeof b?.encendido !== "boolean") return NextResponse.json({ error: "Indica encendido: true o false" }, { status: 400 });
  const db = createAdminSupabase();
  try {
    if (b.encendido) {
      const faltan = faltanNecesarios((await estado(db, n.tenantId)).pasos);
      if (faltan.length) return NextResponse.json({ error: `Antes de encenderlo falta: ${faltan.map((p) => p.titulo.toLowerCase()).join(", ")}.` }, { status: 409 });
    }
    const u = await db.from("agent_whatsapp_settings").update({ enabled: b.encendido }).eq("tenant_id", n.tenantId).select("tenant_id").maybeSingle();
    if (u.error || !u.data) return NextResponse.json({ error: "Este negocio todavía no tiene su WhatsApp conectado" }, { status: 409 });
    return NextResponse.json({ encendido: b.encendido });
  } catch { return NextResponse.json({ error: "No se pudo guardar" }, { status: 500 }); }
}
