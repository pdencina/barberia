// Ayudas del conector MCP (OAuth 2.1 con PKCE). Los tokens solo se guardan como huella SHA-256.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const aleatorio = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const ACCESS_MS = 60 * 60 * 1000;
export const REFRESH_MS = 30 * 24 * 60 * 60 * 1000;
export const CODE_MS = 10 * 60 * 1000;

/** Dirección pública de este servidor (según cómo llegó la petición). */
export function baseUrl(req: Request): string {
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host") || new URL(req.url).host;
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** PKCE S256: base64url(sha256(verifier)) debe ser igual al desafío. */
export function pkceOk(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  const calc = createHash("sha256").update(verifier).digest("base64url");
  const a = Buffer.from(calc), b = Buffer.from(challenge);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Firma de la pantalla de consentimiento: evita que otra página apruebe por la persona (CSRF). */
export function firmaConsentimiento(partes: string[]): string {
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY || "sin-clave";
  return createHmac("sha256", clave).update(partes.join("|")).digest("hex");
}
export function firmaOk(partes: string[], firma: string): boolean {
  const a = Buffer.from(firmaConsentimiento(partes)), b = Buffer.from(firma || "");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Direcciones de vuelta permitidas: https, o localhost para pruebas. */
export function redirectValido(u: string): boolean {
  try {
    const x = new URL(u);
    if (x.hash) return false;
    return x.protocol === "https:" || (x.protocol === "http:" && (x.hostname === "localhost" || x.hostname === "127.0.0.1"));
  } catch { return false; }
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

/** client_id que es una dirección https (documento de metadatos del cliente): solo de Anthropic. */
export function esClienteDocumento(clientId: string): boolean {
  try { const u = new URL(clientId); return u.protocol === "https:" && /(^|\.)(claude\.ai|claude\.com|anthropic\.com)$/.test(u.hostname); } catch { return false; }
}
