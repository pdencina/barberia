import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/accounting";
import { contextoChats } from "@/lib/agente/chats-acceso";

// Interesados: quienes escribieron por WhatsApp. Solo administración y siempre del negocio de la sesión.
export const dynamic = "force-dynamic";
const falta = (e: any) => !!e && ["42P01", "42703", "PGRST205", "PGRST204"].includes(e.code);
const ultimos8 = (t: unknown) => String(t ?? "").replace(/\D/g, "").slice(-8);
const celda = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;

export async function GET(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const db = createAdminSupabase();
  const leads = await fetchAllRows<any>(() => db.from("agent_leads").select("id,telefono,origen,primer_mensaje,tema,mensajes,primera_vez,ultima_vez,estado,acepta_promociones,no_contactar,notas").eq("tenant_id", c.tenantId).order("ultima_vez", { ascending: false }))
    .catch((e: any) => e);
  if (!Array.isArray(leads)) return falta(leads) ? NextResponse.json({ error: "Falta aplicar la migración 196" }, { status: 409 }) : NextResponse.json({ error: "No se pudo leer" }, { status: 500 });
  // Quien ya es cliente (reservó o está en la ficha de clientes) se marca con su nombre.
  const nombres = new Map<string, string>();
  try { for (const x of await fetchAllRows<any>(() => db.from("clients").select("name,phone").eq("tenant_id", c.tenantId))) { const k = ultimos8(x.phone); if (k.length === 8) nombres.set(k, String(x.name ?? "")); } } catch { /* se muestra sin nombres */ }
  const filas = leads.map((l) => ({ ...l, cliente: nombres.get(ultimos8(l.telefono)) ?? null }));
  if (req.nextUrl.searchParams.get("csv") === "1") {
    const cab = ["Teléfono", "Cliente", "Tema", "Origen", "Primer mensaje", "Mensajes", "Primera vez", "Última vez", "Estado", "Acepta promociones", "No contactar", "Notas"];
    const cuerpo = filas.map((f) => [`+${f.telefono}`, f.cliente ?? "", f.tema, f.origen ?? "", f.primer_mensaje ?? "", f.mensajes, f.primera_vez, f.ultima_vez, f.estado, f.acepta_promociones ? "sí" : "no", f.no_contactar ? "sí" : "no", f.notas ?? ""].map(celda).join(","));
    return new NextResponse("﻿" + [cab.map(celda).join(","), ...cuerpo].join("\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="interesados.csv"' } });
  }
  return NextResponse.json({ interesados: filas });
}

export async function PATCH(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const b = await req.json().catch(() => null);
  if (typeof b?.id !== "string" || !/^[0-9a-f-]{36}$/i.test(b.id)) return NextResponse.json({ error: "Interesado no válido" }, { status: 400 });
  const cambios: Record<string, unknown> = {};
  if (b.estado !== undefined) { if (!["nuevo", "contactado", "descartado"].includes(b.estado)) return NextResponse.json({ error: "Estado no válido" }, { status: 400 }); cambios.estado = b.estado; }
  if (typeof b.acepta_promociones === "boolean") cambios.acepta_promociones = b.acepta_promociones;
  if (typeof b.no_contactar === "boolean") { cambios.no_contactar = b.no_contactar; if (b.no_contactar) cambios.acepta_promociones = false; }
  if (typeof b.notas === "string") cambios.notas = b.notas.trim().slice(0, 500) || null;
  if (!Object.keys(cambios).length) return NextResponse.json({ error: "Nada que cambiar" }, { status: 400 });
  const r = await createAdminSupabase().from("agent_leads").update(cambios).eq("tenant_id", c.tenantId).eq("id", b.id);
  return r.error ? NextResponse.json({ error: "No se pudo guardar" }, { status: 500 }) : NextResponse.json({ ok: true });
}
