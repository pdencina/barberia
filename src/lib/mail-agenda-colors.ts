// Colores del correo de la boleta: los mismos de la página de reservas del negocio (tema + color principal).
// Prioridad igual que la página: diseño propio de la agenda → tema/color del negocio → «negro con blanco» (el de siempre).
import { isAppTheme, isDarkTheme, normalizeTheme, type AppTheme } from "@/lib/themes";
import { MAIL_PALETTES } from "@/lib/mail-theme";
import { esHexAcento } from "@/lib/accent";
import { resolverTemaCliente } from "@/lib/client-theme";
import { claveDe, CLAVE_GENERAL, normalizarPorPantalla, textoSobre } from "@/lib/diseno-agenda";

export interface TokensBoleta {
  theme: AppTheme; dark: boolean; bg: string; text: string; muted: string; muted2: string; faint: string; line: string; soft: string;
  accent: string; btnBg: string; btnText: string; plaque: string;
}

export function tokensBoleta(themeIn?: string | null, accentIn?: string | null): TokensBoleta {
  const theme = isAppTheme(themeIn) ? themeIn : "monochrome-dark";
  const p = MAIL_PALETTES[normalizeTheme(theme)];
  const dark = isDarkTheme(theme);
  const accent = esHexAcento(accentIn) ? accentIn : null;
  return {
    theme, dark, bg: p.page, text: p.text, muted: p.muted, muted2: p.text2, faint: p.muted, line: p.line, soft: p.soft2,
    accent: accent && !dark ? accent : p.accent,
    btnBg: accent || p.accent, btnText: accent ? textoSobre(accent) : p.onAccent,
    plaque: dark ? "#FFFFFF" : "#111111",
  };
}

async function coloresDeTenant(sb: any, tenantId: string): Promise<{ theme: string | null; accent: string | null }> {
  let r: any = await sb.from("tenants").select("theme, client_theme_enabled, client_theme, client_accent").eq("id", tenantId).maybeSingle();
  if (r.error) r = await sb.from("tenants").select("theme, client_theme_enabled").eq("id", tenantId).maybeSingle();
  const t = r.data;
  const { data: filas } = await sb.from("platform_settings").select("key, value").in("key", [CLAVE_GENERAL, claveDe(tenantId)]);
  const de = (k: string) => (filas as any[] | null)?.find((f) => f.key === k)?.value;
  const propio = de(claveDe(tenantId));
  const diseno = normalizarPorPantalla(propio && !propio.usarGeneral ? propio : de(CLAVE_GENERAL)).movil;
  return {
    theme: (isAppTheme(diseno?.fondo) ? diseno.fondo : null) || resolverTemaCliente(t),
    accent: diseno?.tarjetas?.colores?.principal || (esHexAcento(t?.client_accent) ? t.client_accent : null),
  };
}

export async function coloresAgendaDeVenta(sb: any, transactionId: string): Promise<{ theme: string | null; accent: string | null }> {
  try {
    const { data: tx } = await sb.from("transactions").select("tenant_id").eq("id", transactionId).maybeSingle();
    return tx?.tenant_id ? await coloresDeTenant(sb, tx.tenant_id) : { theme: null, accent: null };
  } catch { return { theme: null, accent: null }; }
}

export async function coloresAgendaDeCita(sb: any, appointmentId?: string | null): Promise<{ theme: string | null; accent: string | null }> {
  try {
    if (!appointmentId) return { theme: null, accent: null };
    const { data: a } = await sb.from("appointments").select("tenant_id").eq("id", appointmentId).maybeSingle();
    return a?.tenant_id ? await coloresDeTenant(sb, a.tenant_id) : { theme: null, accent: null };
  } catch { return { theme: null, accent: null }; }
}

/** Recolorea el cuerpo de un correo de cita (escrito con los colores claros de siempre) con los colores de la agenda. */
export function recolorearCuerpo(html: string, T: TokensBoleta): string {
  return html
    .replace(/background:#0F8B8D;color:#FFFFFF/gi, `background:${T.btnBg};color:${T.btnText}`)
    .replace(/#0F8B8D/gi, T.accent)
    .replace(/background:#F3F4F6;color:#374151/gi, `background:${T.soft};color:${T.muted2}`)
    .replace(/#111827/gi, T.text).replace(/#374151/gi, T.muted2).replace(/#6B7280/gi, T.muted).replace(/#9CA3AF/gi, T.muted)
    .replace(/#EEF0F2/gi, T.line).replace(/#E5E7EB/gi, T.line).replace(/#F9FAFB/gi, T.soft).replace(/#F0FAFA/gi, T.soft);
}
