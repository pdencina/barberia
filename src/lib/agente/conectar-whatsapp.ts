// «Conectar WhatsApp» (Embedded Signup de Meta): el negocio conecta SU número desde re-booking.
// Apagado mientras falten NEXT_PUBLIC_META_APP_ID y NEXT_PUBLIC_META_ES_CONFIG_ID (Meta debe aprobar la app antes).
export const conectarDisponible = () => !!(process.env.NEXT_PUBLIC_META_APP_ID && process.env.NEXT_PUBLIC_META_ES_CONFIG_ID);

export const esIdMeta = (v: unknown): v is string => typeof v === "string" && /^\d{5,30}$/.test(v);

type Fetch = (url: string, init?: any) => Promise<{ ok: boolean; json: () => Promise<any> }>;
export interface DepsConexion { fetch: Fetch; version: string; appId: string; appSecret: string }

/** Cambia el código de un solo uso de la ventana de Meta por el permiso del negocio. */
export async function canjearCodigo(code: string, d: DepsConexion): Promise<string | null> {
  const u = new URL(`https://graph.facebook.com/${d.version}/oauth/access_token`);
  u.searchParams.set("client_id", d.appId); u.searchParams.set("client_secret", d.appSecret); u.searchParams.set("code", code);
  const r = await d.fetch(u.toString(), { redirect: "error" });
  const j = await r.json().catch(() => null);
  return r.ok && typeof j?.access_token === "string" ? j.access_token : null;
}

/** El número tiene que pertenecer a la cuenta de WhatsApp que eligió el negocio (no se confía en lo que manda el navegador). */
export async function numeroEnCuenta(token: string, wabaId: string, phoneId: string, d: DepsConexion): Promise<boolean> {
  const r = await d.fetch(`https://graph.facebook.com/${d.version}/${wabaId}/phone_numbers?fields=id`, { headers: { Authorization: `Bearer ${token}` }, redirect: "error" });
  const j = await r.json().catch(() => null);
  return r.ok && Array.isArray(j?.data) && j.data.some((x: any) => String(x?.id) === phoneId);
}

/** Con coexistencia Meta puede avisar solo la cuenta, sin el número: se toma el que está en la app del celular (o el único que haya). */
export async function numeroDeLaApp(token: string, wabaId: string, d: DepsConexion): Promise<string | null> {
  const r = await d.fetch(`https://graph.facebook.com/${d.version}/${wabaId}/phone_numbers?fields=id,is_on_biz_app`, { headers: { Authorization: `Bearer ${token}` }, redirect: "error" });
  const j = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(j?.data)) return null;
  const enApp = j.data.filter((x: any) => x?.is_on_biz_app === true), lista = enApp.length ? enApp : j.data;
  return lista.length === 1 && esIdMeta(String(lista[0]?.id)) ? String(lista[0].id) : null;
}

/** Suscribe la app de re-booking a la cuenta (para recibir los mensajes) y registra el número. El registro falla si el número usa la app a la vez (coexistencia): eso no es error. */
export async function activarNumero(token: string, wabaId: string, phoneId: string, pin: string, d: DepsConexion, coexistencia = false): Promise<boolean> {
  const h = { Authorization: `Bearer ${token}`, "content-type": "application/json" };
  const s = await d.fetch(`https://graph.facebook.com/${d.version}/${wabaId}/subscribed_apps`, { method: "POST", headers: h, redirect: "error" });
  if (!s.ok) return false;
  // El número que sigue en la app ya está registrado: Meta pide no registrarlo de nuevo.
  if (!coexistencia) await d.fetch(`https://graph.facebook.com/${d.version}/${phoneId}/register`, { method: "POST", headers: h, body: JSON.stringify({ messaging_product: "whatsapp", pin }), redirect: "error" }).catch(() => null);
  return true;
}
