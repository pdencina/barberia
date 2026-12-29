import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { contextoChats } from "@/lib/agente/chats-acceso";
import { consultarCerebro } from "@/lib/agente/cerebro-negocio";
import { crearRepositorioDatosNegocio } from "@/lib/agente/datos-negocio";
import { ahoraChile, sumar } from "@/lib/agente/disponibilidad";
import { CASOS_PRUEBA, citaSimulada, etiquetaDe } from "@/lib/agente/casos-prueba";

// Prueba del agente inteligente: muestra qué haría con un mensaje. No envía nada, no toca la agenda ni guarda conversaciones. Sí gasta tokens del negocio.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  return NextResponse.json({ casos: CASOS_PRUEBA.map((x) => x.texto) });
}

export async function POST(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const body = await req.json().catch(() => null);
  const caso = Number.isInteger(body?.caso) ? CASOS_PRUEBA[body.caso] : null;
  const texto = caso?.texto ?? (typeof body?.texto === "string" ? body.texto.trim().slice(0, 300) : "");
  if (!texto) return NextResponse.json({ error: "Escribe un mensaje" }, { status: 400 });
  const db = createAdminSupabase();
  try {
    const datos = await crearRepositorioDatosNegocio(db).datosDelNegocio(c.tenantId);
    const hoy = ahoraChile(Date.now()).fecha;
    const citas = caso?.cita ? [citaSimulada(caso.cita, sumar(hoy, caso.cita.dias), datos?.profesionales?.[0]?.nombre ?? "tu profesional")] : [];
    const r = await consultarCerebro(db, { tenantId: c.tenantId, contactHash: null, texto, datos, citas: async () => citas, prueba: caso?.antes ?? [] });
    if (r === "sin_cupo") return NextResponse.json({ error: "La IA llegó a su tope del mes: no se puede probar hasta subirlo o hasta el día 1." }, { status: 409 });
    const etiqueta = etiquetaDe(r);
    const detalle = r === null ? "" : r.tipo === "persona" ? r.resumen : r.tipo === "accion" ? (r.accion === "ver_horas" ? r.consulta : "") : r.texto;
    return NextResponse.json({ etiqueta, detalle, ok: caso ? caso.espera.includes(etiqueta as any) : null });
  } catch { return NextResponse.json({ error: "No se pudo probar" }, { status: 500 }); }
}
