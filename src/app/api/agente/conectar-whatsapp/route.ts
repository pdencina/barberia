import { NextRequest, NextResponse } from "next/server";
import { randomInt } from "crypto";
import { createAdminSupabase, resolveTenantForRequest, isManagerLevel } from "@/lib/supabase/server";
import { encryptSecret, secretBoxReady } from "@/lib/secret-box";
import { conectarDisponible, esIdMeta, canjearCodigo, numeroEnCuenta, numeroDeLaApp, activarNumero, type DepsConexion } from "@/lib/agente/conectar-whatsapp";
import { pedirSincronizacion } from "@/lib/agente/historial-coexistencia";

export const dynamic = "force-dynamic";

// El negocio de la sesión conecta SU número. El permiso de Meta se guarda cifrado y nunca vuelve al navegador.
export async function POST(req: NextRequest) {
  if (!conectarDisponible()) return NextResponse.json({ error: "Conectar WhatsApp aún no está disponible" }, { status: 404 });
  const g = await isManagerLevel();
  if (!g.ok || g.role === "receptionist") return NextResponse.json({ error: "Solo administración" }, { status: 403 });
  const { tenantId, denied } = await resolveTenantForRequest(req.nextUrl.searchParams.get("tenantId"));
  if (denied || !tenantId || tenantId === "ALL") return NextResponse.json({ error: "Negocio no válido" }, { status: 400 });
  if (!secretBoxReady() || !process.env.WHATSAPP_APP_SECRET || !process.env.WHATSAPP_API_VERSION) return NextResponse.json({ error: "Falta configurar el servidor" }, { status: 500 });

  const b = await req.json().catch(() => null);
  const code = typeof b?.code === "string" && b.code.length < 2000 ? b.code : null;
  const coexistencia = process.env.NEXT_PUBLIC_META_ES_COEXISTENCIA === "1";
  if (!code || !(esIdMeta(b?.phoneNumberId) || (coexistencia && !b?.phoneNumberId)) || !esIdMeta(b?.wabaId)) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });

  const d: DepsConexion = { fetch: (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(10000) }) as any, version: process.env.WHATSAPP_API_VERSION, appId: process.env.NEXT_PUBLIC_META_APP_ID!, appSecret: process.env.WHATSAPP_APP_SECRET };
  const token = await canjearCodigo(code, d);
  if (!token) return NextResponse.json({ error: "Meta no aceptó la conexión. Inténtalo de nuevo." }, { status: 400 });
  if (!b.phoneNumberId) b.phoneNumberId = await numeroDeLaApp(token, b.wabaId, d);
  if (!b.phoneNumberId) return NextResponse.json({ error: "No pudimos identificar el número. Escríbenos para conectarlo." }, { status: 400 });
  if (!(await numeroEnCuenta(token, b.wabaId, b.phoneNumberId, d))) return NextResponse.json({ error: "Ese número no está en tu cuenta de WhatsApp" }, { status: 400 });

  // Si el negocio ya atiende por otro número, cambiarlo exige confirmación explícita (el número actual dejaría de atender).
  const previo = await createAdminSupabase().from("agent_whatsapp_settings").select("phone_number_id,enabled").eq("tenant_id", tenantId).maybeSingle();
  if (previo.data?.enabled && previo.data.phone_number_id && previo.data.phone_number_id !== b.phoneNumberId && b.reemplazar !== true) return NextResponse.json({ error: "Este negocio ya tiene un número conectado. Confirma el cambio para continuar." }, { status: 409 });

  const db = createAdminSupabase();
  const otro = await db.from("agent_whatsapp_settings").select("tenant_id").or(`phone_number_id.eq.${b.phoneNumberId},phone_number_id_2.eq.${b.phoneNumberId}`).neq("tenant_id", tenantId).limit(1);
  if (otro.error) return NextResponse.json({ error: "Falta aplicar la migración 204" }, { status: 409 });
  if (otro.data?.length) return NextResponse.json({ error: "Ese número ya está conectado a otro negocio" }, { status: 409 });

  if (!(await activarNumero(token, b.wabaId, b.phoneNumberId, String(randomInt(100000, 1000000)), d, coexistencia))) return NextResponse.json({ error: "No se pudo activar el número en Meta" }, { status: 502 });

  const fila = { tenant_id: tenantId, phone_number_id: b.phoneNumberId, waba_id: b.wabaId, access_token_cifrado: encryptSecret(token), conectado_at: new Date().toISOString(), enabled: true };
  const r = await db.from("agent_whatsapp_settings").upsert(fila, { onConflict: "tenant_id" });
  if (r.error) return NextResponse.json({ error: ["42703", "PGRST204"].includes(r.error.code) ? "Falta aplicar la migración 204" : "No se pudo guardar" }, { status: 500 });
  // Coexistencia: la fila ya está guardada (el webhook la necesita). Si Meta falla, la conexión queda igual.
  if (coexistencia && !(await pedirSincronizacion(token, b.phoneNumberId, d))) console.error("conectar-whatsapp: no se pudo pedir el historial", tenantId);
  return NextResponse.json({ ok: true });
}
