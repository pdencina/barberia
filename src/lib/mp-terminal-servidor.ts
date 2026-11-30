import { createAdminSupabase, requireTenantRole } from "@/lib/supabase/server";
import { deviceIdDesdeSerie } from "@/lib/mp-terminal";

/** La máquina (de un negocio que quien pide puede administrar) y el token con que se le habla. El token nunca sale del servidor. */
export async function maquinaConToken(terminalId: unknown, tenantPedido: unknown) {
  const guard = await requireTenantRole(["admin", "super_admin"], typeof tenantPedido === "string" ? tenantPedido : null);
  if (!guard.ok) return { ok: false as const, response: guard.response };
  const sb = createAdminSupabase();
  const { data: t } = await sb.from("mp_terminals").select("id, device_id, access_token").eq("id", String(terminalId || "")).eq("tenant_id", guard.tenantId).eq("active", true).maybeSingle();
  if (!t) return { ok: false as const, error: "No encontré esa máquina", status: 404 };
  const { data: s } = await sb.from("tenant_settings").select("mp_access_token").eq("tenant_id", guard.tenantId).maybeSingle();
  const token: string | null = (t as any).access_token || (s as any)?.mp_access_token || null;
  if (!token) return { ok: false as const, error: "Primero guarda tu Access Token de Mercado Pago", status: 400 };
  // Las registradas antes sin «N950» se corrigen solas al activarlas o probarlas: nadie tiene que volver a escribir el número.
  let deviceId = (t as any).device_id as string;
  const armado = deviceIdDesdeSerie(deviceId);
  if (armado.ok && armado.deviceId !== deviceId) {
    const { error } = await sb.from("mp_terminals").update({ device_id: armado.deviceId }).eq("id", (t as any).id);
    if (!error) deviceId = armado.deviceId;
  }
  return { ok: true as const, sb, userId: guard.userId, tenantId: guard.tenantId, terminalId: (t as any).id as string, deviceId, token };
}

/** Marca (platform_settings) de que Mercado Pago aceptó el modo Punto de Venta para esa máquina. */
export const clavePdv = (terminalId: string) => `pdv:${terminalId}`;
