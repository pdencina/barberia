// Permiso (token) de Meta para enviar desde el número de un negocio (migración 204).
// Negocio conectado con «Conectar WhatsApp»: usa SU token, guardado cifrado, y sus mensajes se cobran a SU cuenta de Meta.
// Negocio sin token propio (Levels y el alta manual de siempre): usa WHATSAPP_ACCESS_TOKEN, igual que antes.
import { decryptSecret, secretBoxReady } from "@/lib/secret-box";

export const tokenGlobal = () => process.env.WHATSAPP_ACCESS_TOKEN ?? "";

/** Descifra el token guardado; si no hay, o no se puede descifrar, cae al token de siempre. */
export function tokenDesdeCifrado(cifrado: unknown): string {
  if (typeof cifrado !== "string" || !cifrado || !secretBoxReady()) return tokenGlobal();
  try { return decryptSecret(cifrado) || tokenGlobal(); } catch { return tokenGlobal(); }
}

/** El negocio que resolvió el webhook puede traer su token ya descifrado. */
export const tokenMeta = (negocio: { token?: string | null } | null | undefined) => negocio?.token || tokenGlobal();

/** Para rutas que solo tienen el tenantId (recordatorios, chats, confirmaciones). Sin la columna 204: token de siempre. */
export async function tokenDeNegocio(db: any, tenantId: string): Promise<string> {
  const r = await db.from("agent_whatsapp_settings").select("access_token_cifrado").eq("tenant_id", tenantId).maybeSingle();
  return r.error ? tokenGlobal() : tokenDesdeCifrado(r.data?.access_token_cifrado);
}
