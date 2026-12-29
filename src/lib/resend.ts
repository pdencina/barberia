import { htmlCorreoBienvenida, esc } from "@/lib/mail-bienvenida-base";
import { fraseCorreoPlazo } from "@/lib/cambio-cliente";
import { lineaContactoHtml } from "@/lib/contacto-negocio";
import { getResendClient } from "@/lib/resend-client";
import { plantillaOscura, separarCondiciones, negritas, nombrePila, type DisenoCorreo } from "@/lib/correo-oscuro";
import { couponDiscountText, linkConCupon } from "@/lib/retention-message";
import { receiptThanksHtml } from "@/lib/receipt-thanks";
import { logoEsClaro } from "@/lib/logo-claro";
import { coloresAgendaDeVenta, coloresAgendaDeCita, recolorearCuerpo, tokensBoleta, type TokensBoleta } from "@/lib/mail-agenda-colors";
import type { CorreoLinks } from "@/lib/post-service-links";
import type { AppTheme } from "@/lib/themes";
import { horaAmPm } from "@/lib/hora-ampm";

interface SendReceiptParams {
  to: string;
  clientName: string;
  transactionId: string;
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
  subtotal: number;
  discount: number;
  // Abono que la clienta ya había pagado al reservar: no es un descuento, se muestra aparte. `discount` es solo el descuento real.
  prepaid?: number;
  total: number;
  paymentMethod: string;
  date: Date;
  barberName: string;
  // Business's own logo (tenants.logo_url). Falls back to the generic re-booking
  // logo when the salon hasn't uploaded one.
  businessLogoUrl?: string | null;
  // Nombre del negocio: se muestra si el negocio no tiene logo cargado.
  businessName?: string | null;
  // Boleta electronica del SII asociada a esta venta (si el negocio la tiene activada).
  boletaFolio?: number | null;
  boletaPdfUrl?: string | null;
  boletaPdfBase64?: string | null;
  // Enlaces del agradecimiento (calificar en Google Maps o en re-booking, y agendar). Sin esto se usa la calificacion interna de siempre.
  links?: CorreoLinks | null;
}

export async function sendReceipt(params: SendReceiptParams) {
  const {
    to,
    clientName,
    transactionId,
    items,
    subtotal,
    discount,
    prepaid,
    total,
    paymentMethod,
    date,
    barberName,
    businessLogoUrl,
    businessName,
    boletaFolio,
    boletaPdfUrl,
    boletaPdfBase64,
    links,
  } = params;

  const paymentLabel: Record<string, string> = {
    cash: "Efectivo",
    debit_card: "Tarjeta Debito",
    credit_card: "Tarjeta Credito",
    transfer: "Transferencia",
    mixed: "Mixto",
  };

  const esc = (v: string) =>
    String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const money = (n: number) => `$${Number(n).toLocaleString("es-CL")}`;
  const FONT = "'Plus Jakarta Sans', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
  const ACCENT = "#0F8B8D"; // color corporativo re-booking
  const dateLabel = new Date(date).toLocaleDateString("es-CL", {
    day: "numeric", month: "long", year: "numeric", timeZone: "America/Santiago",
  });
  const receiptNumber = transactionId.slice(-8).toUpperCase();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://re-booking.cl";

  const colores = await coloresAgendaDeVenta((await import("@/lib/supabase/server")).createAdminSupabase(), transactionId);
  const T0 = tokensBoleta(colores.theme, colores.accent);
  const T = { ...T0, logoSrc: T0.dark ? "https://www.re-booking.cl/logo-horizontal-white.png" : T0.theme === "rose" ? "https://www.re-booking.cl/logo-horizontal-rose.png" : "https://www.re-booking.cl/logo-horizontal.png" };
  // Desglose tributario (retención o IVA) si el negocio lo pidió. Si algo falla, la boleta sale igual.
  const desglose = await import("@/lib/supabase/server")
    .then(async ({ createAdminSupabase }) => (await import("@/lib/impuesto-auto")).desgloseBoletaDeVenta(createAdminSupabase(), transactionId))
    .catch(() => null);
  const desgloseHtml = desglose ? `<tr><td style="padding:6px 0 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${T.soft};border-radius:12px;"><tr><td style="padding:14px 16px;">
        <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:${T.muted};font-weight:700;">Desglose tributario (incluido en el valor)</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${desglose.map(([n, v]) => `<tr><td style="padding:4px 0 0 0;font-size:13px;color:${T.muted};">${esc(n)}</td><td align="right" style="padding:4px 0 0 0;font-size:13px;color:${T.text};font-weight:600;">${v < 0 ? "-" : ""}${money(Math.abs(v))}</td></tr>`).join("")}</table>
      </td></tr></table></td></tr>` : "";

  const itemsHtml = items
    .map(
      (item) => `
        <tr>
          <td style="padding:14px 0;border-bottom:1px solid ${T.line};font-size:15px;color:${T.text};line-height:1.35;">${esc(item.description)}${item.quantity > 1 ? `<span style="color:${T.muted};"> × ${item.quantity}</span>` : ""}</td>
          <td align="right" valign="top" style="padding:14px 0 14px 12px;border-bottom:1px solid ${T.line};font-size:15px;color:${T.text};white-space:nowrap;">${money(item.total)}</td>
        </tr>`
    )
    .join("");

  // Encabezado: el logo del negocio es lo principal. Si no tiene, se usa el nombre del
  // negocio en texto y, como ultimo recurso, el logo de re-booking (version a color).
  // El correo es negro: un logo claro (p. ej. blanco sobre transparente) se ve directo; los demás van sobre una placa blanca.
  let logoClaro = false;
  if (businessLogoUrl) {
    try {
      const r = await fetch(businessLogoUrl, { signal: AbortSignal.timeout(2500) });
      if (r.ok) logoClaro = logoEsClaro(new Uint8Array(await r.arrayBuffer()));
    } catch { /* sin red: se muestra tal cual */ }
  }
  const headerBrand = businessLogoUrl
    ? (T.dark ? !logoClaro : logoClaro)
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${T.plaque}" style="background:${T.plaque};border-radius:14px;padding:10px 14px;"><img src="${esc(businessLogoUrl)}" alt="${esc(businessName || "Logo")}" height="40" style="display:block;height:40px;max-width:180px;width:auto;object-fit:contain;border:0;" /></td></tr></table>`
      : `<img src="${esc(businessLogoUrl)}" alt="${esc(businessName || "Logo")}" height="40" style="display:block;height:40px;max-width:200px;width:auto;object-fit:contain;border:0;" />`
    : businessName
      ? `<div style="font-size:18px;font-weight:600;letter-spacing:-0.2px;color:${T.text};">${esc(businessName)}</div>`
      : `<img src="${T.logoSrc}" alt="re-booking" height="28" style="display:block;height:28px;width:auto;border:0;" />`;

  const infoCell = (label: string, value: string) => `
        <td valign="top" style="padding:0 12px 16px 0;width:50%;">
          <div style="font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:${T.muted};">${label}</div>
          <div style="font-size:14px;color:${T.text};margin-top:4px;">${value}</div>
        </td>`;
  const filaTotal = (label: string, value: string, color = T.muted2) => `<tr>
            <td style="padding:4px 0;font-size:14px;color:${color};">${label}</td>
            <td align="right" style="padding:4px 0;font-size:14px;color:${color};">${value}</td>
          </tr>`;

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Boleta ${receiptNumber}</title>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>:root{color-scheme:light only;supported-color-schemes:light only;}</style>
</head>
<body bgcolor="${T.bg}" style="margin:0;padding:0;background:${T.bg};font-family:${FONT};-webkit-text-size-adjust:100%;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${T.bg}" style="background:${T.bg};">
  <tr><td align="center" style="padding:40px 20px;">
    <table role="presentation" width="520" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:520px;">
      <tr><td style="padding:0 0 36px 0;">${headerBrand}</td></tr>

      <tr><td style="padding:0 0 4px 0;font-size:13px;color:${T.muted};">${boletaFolio ? "Boleta electrónica" : "Boleta"} N° ${boletaFolio ? esc(String(boletaFolio)) : receiptNumber} · ${dateLabel}</td></tr>
      <tr><td style="padding:0 0 32px 0;font-size:44px;line-height:1.1;font-weight:600;letter-spacing:-1.5px;color:${T.text};">${money(total)}</td></tr>

      <tr><td style="padding:0 0 8px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>${infoCell("Cliente", esc(clientName))}${infoCell("Profesional", esc(barberName))}</tr>
          <tr>${infoCell("Forma de pago", esc(paymentLabel[paymentMethod] || paymentMethod))}${boletaFolio && boletaPdfUrl && /^https?:\/\//.test(boletaPdfUrl) ? infoCell("Documento", `<a href="${esc(boletaPdfUrl)}" style="color:${T.text};text-decoration:underline;">Ver boleta (SII)</a>`) : "<td></td>"}</tr>
        </table>
      </td></tr>

      <tr><td style="padding:0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${T.text};">
          <tbody>${itemsHtml}</tbody>
        </table>
      </td></tr>

      <tr><td style="padding:16px 0 8px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          ${filaTotal("Subtotal", money(subtotal))}
          ${discount > 0 ? filaTotal("Descuento", `-${money(discount)}`, T.accent) : ""}
          ${prepaid && prepaid > 0 ? filaTotal("Abono pagado al reservar", `-${money(prepaid)}`, T.accent) : ""}
          <tr>
            <td style="padding:12px 0 0 0;font-size:15px;color:${T.text};font-weight:600;">Total pagado</td>
            <td align="right" style="padding:12px 0 0 0;font-size:15px;color:${T.text};font-weight:600;">${money(total)}</td>
          </tr>
        </table>
      </td></tr>

${desgloseHtml}
${receiptThanksHtml({ links: links || { reviewUrl: `${appUrl}/review/${transactionId}`, reviewLabel: "Califica tu experiencia ★", subject: "", intro: "Tu opinion nos ayuda a mejorar!", bookUrl: `${appUrl}/booking` }, barberName, businessName, accent: ACCENT, tema: T })}

      <tr><td align="center" style="padding:36px 0 0 0;border-top:0;">
        <div style="font-size:11px;color:${T.faint};letter-spacing:0.04em;">Enviado con</div>
        <a href="https://re-booking.cl" style="text-decoration:none;"><img src="${T.logoSrc}" alt="re-booking" height="20" style="display:block;margin:6px auto 0 auto;height:20px;width:auto;border:0;" /></a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

  const resend = getResendClient();
  const { data, error } = await resend.emails.send({
    from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
    to,
    subject: `Tu boleta${businessName ? ` de ${businessName}` : ""} · gracias por tu visita - ${new Date(date).toLocaleDateString("es-CL", { timeZone: "America/Santiago" })}`,
    html,
    ...(boletaFolio && boletaPdfBase64
      ? { attachments: [{ filename: `boleta-${boletaFolio}.pdf`, content: boletaPdfBase64 }] }
      : {}),
  });

  if (error) {
    throw new Error(`Error enviando email: ${error.message}`);
  }

  return data;
}



// ==================== DISEÑO COMUN (claro, igual que la boleta) ====================
const MAIL_ACCENT = "#0F8B8D";
const MAIL_FONT = "'Plus Jakarta Sans', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

// Tokens + logo del correo de una cita, con los colores de la agenda del negocio.
async function temaCorreoCita(appointmentId: string | null | undefined, businessLogoUrl?: string | null) {
  const { createAdminSupabase } = await import("@/lib/supabase/server");
  const sb = createAdminSupabase();
  const c = await coloresAgendaDeCita(sb, appointmentId);
  if (businessLogoUrl === undefined && appointmentId) {
    try {
      const { data: a } = await sb.from("appointments").select("tenant_id").eq("id", appointmentId).maybeSingle();
      const { data: t } = await sb.from("tenants").select("logo_url").eq("id", (a as any)?.tenant_id).maybeSingle();
      businessLogoUrl = (t as any)?.logo_url || null;
    } catch { /* sin logo del negocio */ }
  }
  const T0 = tokensBoleta(c.theme, c.accent);
  const T = { ...T0, logoSrc: T0.dark ? "https://www.re-booking.cl/logo-horizontal-white.png" : T0.theme === "rose" ? "https://www.re-booking.cl/logo-horizontal-rose.png" : "https://www.re-booking.cl/logo-horizontal.png" };
  let claro = false;
  if (businessLogoUrl) {
    try {
      const r = await fetch(businessLogoUrl, { signal: AbortSignal.timeout(2500) });
      if (r.ok) claro = logoEsClaro(new Uint8Array(await r.arrayBuffer()));
    } catch { /* sin red: se muestra tal cual */ }
  }
  const q = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const img = businessLogoUrl ? `<img src="${q(businessLogoUrl)}" alt="Logo" height="40" style="display:block;height:40px;max-width:200px;width:auto;object-fit:contain;border:0;" />` : "";
  const brandHtml = !businessLogoUrl
    ? `<img src="${T.logoSrc}" alt="re-booking" height="28" style="display:block;height:28px;width:auto;border:0;" />`
    : (T.dark ? !claro : claro)
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${T.plaque}" style="background:${T.plaque};border-radius:14px;padding:10px 14px;">${img}</td></tr></table>`
      : img;
  return { T, brandHtml };
}

type TemaCorreo = { T: TokensBoleta & { logoSrc: string }; brandHtml: string };

function mailShell(opts: { label: string; inner: string; businessLogoUrl?: string | null; tema?: TemaCorreo }): string {
  if (opts.tema) {
    const { T, brandHtml } = opts.tema;
    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>:root{color-scheme:light only;supported-color-schemes:light only;}</style>
</head>
<body bgcolor="${T.bg}" style="margin:0;padding:0;background:${T.bg};font-family:${MAIL_FONT};-webkit-text-size-adjust:100%;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${T.bg}" style="background:${T.bg};">
  <tr><td align="center" style="padding:40px 20px;">
    <table role="presentation" width="520" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:520px;">
      <tr><td style="padding:0 0 32px 0;">${brandHtml}</td></tr>
      <tr><td style="padding:0 0 4px 0;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:${T.muted};">${opts.label}</td></tr>
      <tr><td style="color:${T.text};">${recolorearCuerpo(opts.inner, T)}</td></tr>
      <tr><td align="center" style="padding:36px 0 0 0;">
        <div style="font-size:11px;color:${T.faint};letter-spacing:0.04em;">Enviado con</div>
        <a href="https://re-booking.cl" style="text-decoration:none;"><img src="${T.logoSrc}" alt="re-booking" height="20" style="display:block;margin:6px auto 0 auto;height:20px;width:auto;border:0;" /></a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
  }
  const logo = opts.businessLogoUrl
    ? `<img src="${opts.businessLogoUrl.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}" alt="Logo" height="52" style="display:block;margin:0 auto;height:52px;max-width:220px;width:auto;object-fit:contain;border:0;" />`
    : `<img src="https://www.re-booking.cl/logo-horizontal.png" alt="re-booking" height="36" style="display:block;margin:0 auto;height:36px;width:auto;border:0;" />`;
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>:root{color-scheme:light only;supported-color-schemes:light only;}</style>
</head>
<body bgcolor="#F4F6F8" style="margin:0;padding:0;background:#F4F6F8;font-family:${MAIL_FONT};-webkit-text-size-adjust:100%;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F4F6F8" style="background:#F4F6F8;">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="width:100%;max-width:600px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;">
      <tr><td style="height:4px;background:${MAIL_ACCENT};border-radius:16px 16px 0 0;font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr><td align="center" style="padding:32px 36px 8px 36px;">${logo}
        <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:${MAIL_ACCENT};font-weight:700;margin-top:14px;">${opts.label}</div>
      </td></tr>
      <tr><td style="padding:12px 36px 32px 36px;">${opts.inner}</td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

function mailRow(label: string, value: string, strong = false): string {
  return `<tr><td style="padding:10px 0;border-bottom:1px solid #EEF0F2;font-size:13px;color:#6B7280;">${label}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #EEF0F2;font-size:${strong ? 18 : 14}px;color:#111827;font-weight:${strong ? 800 : 600};">${value}</td></tr>`;
}

interface SendBookingConfirmationParams {
  // Tema de colores del negocio si activó "usar los colores del sistema" (tenants.client_theme_enabled). Sin valor: colores de siempre.
  colorTheme?: AppTheme | null;
  // Teléfono del NEGOCIO (tenants.phone) para la línea «¿Dudas?». Sin valor no se muestra ninguno (nunca un número de otro negocio).
  businessPhone?: string | null;
  // Horas de anticipación hasta las que el cliente puede cancelar o modificar (tenants.client_change_hours). Sin valor, el correo no menciona plazo.
  changeHours?: number | null;
  to: string;
  clientName: string;
  barberName: string;
  serviceName: string;
  date: Date;
  duration: number;
  price: number;
  appointmentId?: string;
  // Business's own logo (tenants.logo_url). Falls back to the generic re-booking logo.
  businessLogoUrl?: string | null;
}

// El código personal del cliente para el tótem va en el correo de confirmación (activado por Nico el 17 nov 2026). Para ocultarlo: poner false.
const MOSTRAR_CODIGO_LLEGADA_EN_CORREO = true;

// Recuadro con el código personal del tótem para los correos de la cita (confirmación, modificación y recordatorio).
// Solo sale si el negocio de la cita tiene el tótem desbloqueado; sin eso (o sin la migración 162) el correo sale igual, sin el recuadro.
async function bloqueCodigoTotem(appointmentId?: string | null): Promise<string> {
  if (!appointmentId || !MOSTRAR_CODIGO_LLEGADA_EN_CORREO) return "";
  try {
    const { createAdminSupabase } = await import("@/lib/supabase/server");
    const sb = createAdminSupabase();
    const { data: a } = await sb.from("appointments").select("checkin_code, tenant_id").eq("id", appointmentId).maybeSingle();
    const code = (a as any)?.checkin_code;
    if (!code) return "";
    const { data: t } = await sb.from("tenants").select("kiosk_unlocked").eq("id", (a as any).tenant_id).maybeSingle();
    if (!(t as any)?.kiosk_unlocked) return "";
    return `<div style="text-align:center;margin:22px 0 0;padding:14px;border:1px dashed ${MAIL_ACCENT};border-radius:12px;"><div style="font-size:12px;color:#6B7280;">Tu código personal (digítalo en el tótem del local; es siempre el mismo)</div><div style="font-size:30px;letter-spacing:6px;font-weight:800;color:#111827;margin-top:4px;">${code}</div></div>`;
  } catch { return ""; }
}

// Al cliente se le informa la duración pública del servicio (migración 187), no la que ocupa en la agenda.
async function duracionCorreo(appointmentId: string | null | undefined, duration: number): Promise<number> {
  if (!appointmentId) return duration;
  try {
    const { createAdminSupabase } = await import("@/lib/supabase/server");
    const { duracionVisibleDeCita } = await import("@/lib/duracion-publica");
    return await duracionVisibleDeCita(createAdminSupabase(), appointmentId, duration);
  } catch { return duration; }
}

// Fila(s) del precio en los correos de la cita: si se reservó con cupón, muestra el valor normal, el descuento y lo que se paga.
async function filasPrecio(appointmentId: string | null | undefined, price: number): Promise<string> {
  const fila = (etiqueta: string, valor: string, destacada = false) => `<tr><td style="padding:10px 0;font-size:13px;color:#6B7280;">${etiqueta}</td><td align="right" style="padding:10px 0;font-size:${destacada ? 18 : 14}px;color:${destacada ? MAIL_ACCENT : "#111827"};font-weight:${destacada ? 800 : 600};">${valor}</td></tr>`;
  const pesos = (n: number) => `$${n.toLocaleString("es-CL")}`;
  if (appointmentId) {
    try {
      const { createAdminSupabase } = await import("@/lib/supabase/server");
      const { cuponDeCita } = await import("@/lib/cupon-cita");
      const sb = createAdminSupabase();
      const c = await cuponDeCita(sb, appointmentId, price, { paraAviso: true });
      const { data: cita } = await sb.from("appointments").select("deposit_amount, deposit_status").eq("id", appointmentId).maybeSingle();
      const abono = (cita as any)?.deposit_status === "paid" ? Math.max(0, Math.round(Number((cita as any).deposit_amount) || 0)) : 0;
      if (abono > 0) {
        const d = c?.discount || 0;
        return fila("Valor del servicio", pesos(price)) + (d > 0 ? fila(`Cupón ${c!.code}`, `-${pesos(d)}`) : "") + fila("Abono pagado", `-${pesos(abono)}`) + fila("Pagas en el local", pesos(Math.max(0, price - d - abono)), true);
      }
      if (c && c.discount > 0) {
        return fila("Precio normal", `<s style="color:#9CA3AF;">${pesos(price)}</s>`) + fila(`Cupón ${c.code}${c.dosPersonas ? " (si vienen las 2 personas)" : ""}`, `-${pesos(c.discount)}`) + fila("Pagas en el local", pesos(price - c.discount), true);
      }
      if (c) return fila("Precio", pesos(price), true) + fila(`Cupón ${c.code}`, "Se aplica al pagar");
    } catch { /* sin cupón: precio normal */ }
  }
  return fila("Precio", pesos(price), true);
}

export async function sendBookingConfirmation(params: SendBookingConfirmationParams) {
  const { to, clientName, barberName, serviceName, date, duration, price, appointmentId, businessLogoUrl, changeHours, businessPhone } = params;

  // La hora de la cita se guarda como "hora de pared de Chile escrita como UTC": se formatea siempre como UTC para que el
  // correo muestre la misma hora en cualquier servidor (en Vercel ya era UTC; en uno con hora de Chile se corria 3 horas).
  const dateStr = new Date(date).toLocaleDateString("es-CL", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  const timeStr = horaAmPm(new Date(date).toISOString().slice(11, 16));

  // Código corto para avisar tu llegada en el tótem del local (lo asigna la base al crear la cita; migración 162). Sin él, el correo sale igual.
  const bloqueCodigo = await bloqueCodigoTotem(appointmentId);

  const html = mailShell({
    tema: await temaCorreoCita(appointmentId, businessLogoUrl),
    label: "Cita confirmada",
    businessLogoUrl,
    inner: `
    <p style="font-size:16px;color:#374151;margin:12px 0 20px;">Hola <strong style="color:#111827;">${clientName}</strong>, tu cita está confirmada 🎉</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #EEF0F2;">
      ${mailRow("Servicio", serviceName)}
      ${mailRow("Profesional", barberName)}
      ${mailRow("Fecha", dateStr)}
      ${mailRow("Hora", timeStr, true)}
      ${mailRow("Duración", `${await duracionCorreo(appointmentId, duration)} minutos`)}
      ${await filasPrecio(appointmentId, price)}
    </table>
    ${bloqueCodigo}
    ${appointmentId ? `<div style="text-align:center;margin:26px 0 6px;"><a href="https://www.re-booking.cl/cancel/${appointmentId}" style="display:inline-block;background:${MAIL_ACCENT};color:#FFFFFF;text-decoration:none;padding:12px 28px;border-radius:10px;font-weight:700;font-size:14px;">Cancelar o modificar cita</a></div>` : ""}
    ${appointmentId && typeof changeHours === "number" ? `<p style="text-align:center;font-size:13px;color:#6B7280;margin:10px 0 0;">${fraseCorreoPlazo(changeHours)}</p>` : ""}
    ${lineaContactoHtml("¿Dudas?", businessPhone)}
    <p style="text-align:center;font-size:14px;color:#374151;margin:18px 0 0;">¡Te esperamos!</p>`,
  });

  const resend = getResendClient();
  const enviado = await resend.emails.send({
    from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
    to,
    subject: `Cita confirmada - ${serviceName} con ${barberName} | re-booking`,
    html,
  });
  // El cliente de Resend no lanza error cuando rechaza un envío: sin esto el rechazo pasaba en silencio.
  if (enviado?.error) console.error("Resend rechazó la confirmación de cita:", enviado.error.message);
}


// Aviso al cliente cuando el equipo cambia su cita (hora, profesional o servicios). Mismo formato que la confirmacion.
interface SendAppointmentUpdatedParams {
  // Tema de colores del negocio si activó "usar los colores del sistema" (tenants.client_theme_enabled). Sin valor: colores de siempre.
  colorTheme?: AppTheme | null;
  // Teléfono del NEGOCIO (tenants.phone) para la línea «¿Dudas?». Sin valor no se muestra ninguno (nunca un número de otro negocio).
  businessPhone?: string | null;
  // Horas de anticipación hasta las que el cliente puede cancelar o modificar (tenants.client_change_hours). Sin valor, el correo no menciona plazo.
  changeHours?: number | null;
  to: string;
  clientName: string;
  barberName: string;
  serviceName: string;
  date: Date;
  duration: number;
  price: number;
  appointmentId?: string;
  // Business's own logo (tenants.logo_url). Falls back to the generic re-booking logo.
  businessLogoUrl?: string | null;
}

export async function sendAppointmentUpdated(params: SendAppointmentUpdatedParams) {
  const { to, clientName, barberName, serviceName, date, duration, price, appointmentId, businessLogoUrl, changeHours, businessPhone } = params;

  // La hora de la cita se guarda como "hora de pared de Chile escrita como UTC": se formatea siempre como UTC para que el
  // correo muestre la misma hora en cualquier servidor (en Vercel ya era UTC; en uno con hora de Chile se corria 3 horas).
  const dateStr = new Date(date).toLocaleDateString("es-CL", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  const timeStr = horaAmPm(new Date(date).toISOString().slice(11, 16));

  const bloqueCodigo = await bloqueCodigoTotem(appointmentId);
  const html = mailShell({
    tema: await temaCorreoCita(appointmentId, businessLogoUrl),
    label: "Cita modificada",
    businessLogoUrl,
    inner: `
    <p style="font-size:16px;color:#374151;margin:12px 0 20px;">Hola <strong style="color:#111827;">${clientName}</strong>, tu cita fue modificada. Estos son los datos actualizados:</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #EEF0F2;">
      ${mailRow("Servicio", serviceName)}
      ${mailRow("Profesional", barberName)}
      ${mailRow("Fecha", dateStr)}
      ${mailRow("Hora", timeStr, true)}
      ${mailRow("Duración", `${await duracionCorreo(appointmentId, duration)} minutos`)}
      ${await filasPrecio(appointmentId, price)}
    </table>
    ${bloqueCodigo}
    ${appointmentId ? `<div style="text-align:center;margin:26px 0 6px;"><a href="https://www.re-booking.cl/cancel/${appointmentId}" style="display:inline-block;background:${MAIL_ACCENT};color:#FFFFFF;text-decoration:none;padding:12px 28px;border-radius:10px;font-weight:700;font-size:14px;">Cancelar o modificar cita</a></div>` : ""}
    ${appointmentId && typeof changeHours === "number" ? `<p style="text-align:center;font-size:13px;color:#6B7280;margin:10px 0 0;">${fraseCorreoPlazo(changeHours)}</p>` : ""}
    ${lineaContactoHtml("¿Dudas?", businessPhone)}
    <p style="text-align:center;font-size:14px;color:#374151;margin:18px 0 0;">¡Te esperamos!</p>`,
  });

  const resend = getResendClient();
  await resend.emails.send({
    from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
    to,
    subject: `Cita modificada - ${serviceName} con ${barberName} | re-booking`,
    html,
  });
}


// Aviso al cliente cuando cancela su cita desde el link del correo o desde su portal. Sin este correo, su último aviso
// podía ser «Cita modificada» de una cita que ya no existe (caso del 28 dic 2026: movió la hora y luego canceló en la misma pantalla).
interface SendAppointmentCancelledParams {
  colorTheme?: AppTheme | null;
  businessPhone?: string | null;
  to: string;
  clientName: string;
  barberName: string;
  serviceName: string;
  date: Date;
  appointmentId?: string;
  businessLogoUrl?: string | null;
  // Página de reservas del negocio de la cita (https://www.re-booking.cl/booking?tenant=slug). Sin valor, no se muestra el botón.
  bookingUrl?: string | null;
}

export async function sendAppointmentCancelled(params: SendAppointmentCancelledParams) {
  const { to, clientName, barberName, serviceName, date, appointmentId, businessLogoUrl, businessPhone, bookingUrl } = params;
  // Misma regla de hora que los demás correos de la cita: hora de pared de Chile escrita como UTC.
  const dateStr = new Date(date).toLocaleDateString("es-CL", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  const timeStr = horaAmPm(new Date(date).toISOString().slice(11, 16));
  const html = mailShell({
    tema: await temaCorreoCita(appointmentId, businessLogoUrl),
    label: "Cita cancelada",
    businessLogoUrl,
    inner: `
    <p style="font-size:16px;color:#374151;margin:12px 0 20px;">Hola <strong style="color:#111827;">${clientName}</strong>, tu cita quedó <strong style="color:#111827;">cancelada</strong>. Esta hora ya no está reservada para ti:</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #EEF0F2;">
      ${mailRow("Servicio", serviceName)}
      ${mailRow("Profesional", barberName)}
      ${mailRow("Fecha", dateStr)}
      ${mailRow("Hora", `<s style="color:#9CA3AF;">${timeStr}</s>`, true)}
    </table>
    ${bookingUrl ? `<div style="text-align:center;margin:26px 0 6px;"><a href="${bookingUrl}" style="display:inline-block;background:${MAIL_ACCENT};color:#FFFFFF;text-decoration:none;padding:12px 28px;border-radius:10px;font-weight:700;font-size:14px;">Reservar otra hora</a></div>` : ""}
    <p style="text-align:center;font-size:13px;color:#6B7280;margin:10px 0 0;">Si no fuiste tú o fue un error, contáctanos para ayudarte.</p>
    ${lineaContactoHtml("¿Dudas?", businessPhone)}`,
  });
  const resend = getResendClient();
  const enviado = await resend.emails.send({
    from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
    to,
    subject: `Cita cancelada - ${serviceName} con ${barberName} | re-booking`,
    html,
  });
  if (enviado?.error) console.error("Resend rechazó el aviso de cancelación:", enviado.error.message);
}

interface SendRetentionEmailParams {
  to: string;
  clientName: string;
  message: string;
  couponCode: string | null;
  couponDescription: string | null;
  discountType: string | null;
  discountValue: number | null;
  /** Link de reserva del negocio (si no se pasa, cae al link generico de la plataforma). */
  bookingUrl?: string | null;
  /** Logo del negocio (tenants.logo_url). Si el negocio no subio uno, el correo lleva el logo de re-booking. */
  businessLogoUrl?: string | null;
  /** Imagen de la promoción (ya validada como propia del negocio). */
  imageUrl?: string | null;
  /** Diseño del correo; sin valor, el de siempre. */
  design?: DisenoCorreo;
  /** Asunto propio y titular grande (opcionales). */
  subject?: string;
  title?: string;
  /** Fondo blanco detrás del logo del negocio en el diseño oscuro. */
  logoFondo?: boolean;
  /** Colores propios («Mis colores»), ya validados. */
  colores?: { fondo: string; texto: string; boton: string } | null;
}

// Arma el correo de retencion (asunto + HTML). Lo usa el envio real y la vista previa de Retencion.
export function buildRetentionEmail(params: SendRetentionEmailParams): { subject: string; html: string } {
  const { to, couponCode, couponDescription, discountType, discountValue } = params;
  // El nombre y el mensaje los escribe el negocio/cliente: se escapan antes de ir al HTML.
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const clientName = esc(params.clientName);
  // El mensaje se escribe en varias lineas: se escapa y los saltos de linea pasan a <br> (en HTML, un salto normal se pierde).
  const message = esc(params.message).replace(/\r?\n/g, "<br>");
  // Asunto propio si se escribió uno.
  const asunto = (params.subject || "").trim() || `Te extrañamos ${params.clientName}! | re-booking`;
  if (params.design === "oscuro") {
    const { texto, datos } = separarCondiciones(params.message);
    const url = params.bookingUrl || (process.env.NEXT_PUBLIC_APP_URL ? `${process.env.NEXT_PUBLIC_APP_URL}/booking` : "https://www.re-booking.cl/booking");
    const detalle = couponDiscountText({ code: couponCode || "", discount_type: discountType, discount_value: discountValue }) || couponDescription || "";
    return {
      subject: asunto,
      html: plantillaOscura({
        logoNegocio: params.businessLogoUrl ? esc(params.businessLogoUrl) : null,
        logoFondo: params.logoFondo,
        colores: params.colores,
        titulo: esc((params.title || "").trim()),
        saludo: `Hola, ${esc(nombrePila(params.clientName))}`,
        textoHtml: esc(texto).replace(/\r?\n/g, "<br>"),
        imagen: params.imageUrl ? esc(params.imageUrl) : null,
        datosHtml: datos.map(esc),
        cupon: couponCode ? { codigo: esc(couponCode), detalle: esc(detalle) } : null,
        boton: { url: esc(linkConCupon(url, couponCode)), texto: "Reservar ahora" },
      }),
    };
  }

  const couponHtml = couponCode ? `
    <div style="background: #0F8B8D22; border: 2px dashed #0F8B8D; border-radius: 12px; padding: 20px; margin: 20px 0; text-align: center;">
      <p style="color: #0F8B8D; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin: 0 0 8px;">Cupon de descuento</p>
      <p style="color: #fff; font-size: 28px; font-weight: bold; font-family: monospace; margin: 0 0 8px;">${couponCode}</p>
      <p style="color: #ccc; font-size: 14px; margin: 0;">
        ${discountType === "percentage" ? `${discountValue}% de descuento` : `$${discountValue?.toLocaleString("es-CL")} de descuento`}
      </p>
      ${couponDescription ? `<p style="color: #888; font-size: 12px; margin: 8px 0 0;">${couponDescription}</p>` : ""}
    </div>
  ` : "";

  const bookingUrl = params.bookingUrl
    ? params.bookingUrl
    : process.env.NEXT_PUBLIC_APP_URL
    ? `${process.env.NEXT_PUBLIC_APP_URL}/booking`
    : "https://www.re-booking.cl/booking";

  // Cupon SIN MONTO (solo codigo y texto): no se muestra "$0 de descuento"; el texto del cupon pasa a ser lo principal.
  const discountLine = couponDiscountText({ code: couponCode || "", discount_type: discountType, discount_value: discountValue });
  const couponBox = couponCode ? `
    <div style="background:#F0FAFA;border:2px dashed ${MAIL_ACCENT};border-radius:12px;padding:20px;margin:20px 0;text-align:center;">
      <div style="color:${MAIL_ACCENT};font-size:11px;text-transform:uppercase;letter-spacing:0.14em;font-weight:700;margin-bottom:8px;">${discountLine ? "Cupón de descuento" : "Cupón para ti"}</div>
      <div style="color:#111827;font-size:28px;font-weight:800;font-family:monospace;margin-bottom:8px;">${couponCode}</div>
      ${discountLine ? `<div style="color:#374151;font-size:14px;">${discountLine}</div>` : ""}
      ${couponDescription ? (discountLine
        ? `<div style="color:#6B7280;font-size:12px;margin-top:8px;">${couponDescription}</div>`
        : `<div style="color:#374151;font-size:15px;line-height:1.5;margin-top:4px;">${couponDescription}</div>`) : ""}
    </div>` : "";
  const html = mailShell({
    label: "Te extrañamos",
    businessLogoUrl: params.businessLogoUrl,
    inner: `
    ${(params.title || "").trim() ? `<p style="font-size:24px;line-height:1.2;color:#111827;font-weight:800;margin:12px 0 4px;">${esc((params.title || "").trim())}</p>` : ""}
    <p style="font-size:18px;color:#111827;font-weight:700;margin:12px 0 8px;">Hola ${clientName}!</p>
    <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">${negritas(message)}</p>
    ${params.imageUrl ? `<img src="${esc(params.imageUrl)}" alt="Promoción" width="100%" style="display:block;width:100%;max-width:100%;height:auto;border-radius:12px;margin:16px 0 4px;">` : ""}
    ${couponBox}
    <div style="text-align:center;margin:26px 0 4px;"><a href="${linkConCupon(bookingUrl, couponCode)}" style="display:inline-block;background:${MAIL_ACCENT};color:#FFFFFF;text-decoration:none;padding:13px 32px;border-radius:10px;font-weight:700;font-size:15px;">Agendar ahora</a></div>`,
  });

  return { subject: asunto, html };
}

export async function sendRetentionEmail(params: SendRetentionEmailParams) {
  const { subject, html } = buildRetentionEmail(params);
  const resend = getResendClient();
  await resend.emails.send({
    from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
    to: params.to,
    subject,
    html,
  });
}


interface SendAppointmentReminderParams {
  // Tema de colores del negocio si activó "usar los colores del sistema" (tenants.client_theme_enabled). Sin valor: colores de siempre.
  colorTheme?: AppTheme | null;
  // Teléfono del NEGOCIO (tenants.phone) para la línea «¿Dudas?». Sin valor no se muestra ninguno (nunca un número de otro negocio).
  businessPhone?: string | null;
  to: string;
  clientName: string;
  barberName: string;
  serviceName: string;
  date: Date;
  appointmentId?: string;
}

export async function sendAppointmentReminder(params: SendAppointmentReminderParams) {
  const { to, clientName, barberName, serviceName, date, appointmentId, businessPhone } = params;

  const dateStr = new Date(date).toLocaleDateString("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const timeStr = horaAmPm(new Date(date).toISOString().slice(11, 16));

  const appBase = process.env.NEXT_PUBLIC_APP_URL || "https://www.re-booking.cl";
  const bloqueCodigo = await bloqueCodigoTotem(appointmentId);
  const html = mailShell({
    tema: await temaCorreoCita(appointmentId, undefined),
    label: "Recordatorio de cita",
    inner: `
    <p style="font-size:18px;color:#111827;font-weight:700;margin:12px 0 6px;">Hola ${clientName}!</p>
    <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 20px;">Te recordamos que tienes una cita agendada para mañana:</p>
    <div style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:12px;padding:22px;text-align:center;">
      <div style="font-size:34px;font-weight:800;color:${MAIL_ACCENT};">${timeStr}</div>
      <div style="font-size:14px;color:#374151;margin:2px 0 14px;">${dateStr}</div>
      <div style="border-top:1px solid #E5E7EB;padding-top:12px;font-size:13px;color:#6B7280;">Servicio: <strong style="color:#111827;">${serviceName}</strong><br>Profesional: <strong style="color:#111827;">${barberName}</strong></div>
    </div>
    ${bloqueCodigo}
    ${appointmentId ? `<div style="text-align:center;margin:24px 0 4px;">
      <a href="${appBase}/api/public/confirm-attendance?id=${appointmentId}&action=confirm" style="display:inline-block;background:${MAIL_ACCENT};color:#FFFFFF;text-decoration:none;padding:11px 24px;border-radius:10px;font-weight:700;font-size:14px;margin:0 4px 8px;">✓ Asistiré</a>
      <a href="${appBase}/cancel/${appointmentId}" style="display:inline-block;background:#F3F4F6;color:#374151;text-decoration:none;padding:11px 24px;border-radius:10px;font-weight:700;font-size:14px;margin:0 4px 8px;">✕ No podré ir</a>
    </div>` : ""}
    ${lineaContactoHtml("¿Necesitas reprogramar?", businessPhone)}
    <p style="text-align:center;font-size:14px;color:#374151;margin:18px 0 0;">¡Te esperamos!</p>`,
  });

  const resend = getResendClient();
  await resend.emails.send({
    from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
    to,
    subject: `Recordatorio: ${serviceName} manana a las ${timeStr} | re-booking`,
    html,
  });
}


// ==================== WELCOME EMAIL FOR NEW PROFESSIONALS ====================

interface SendWelcomeParams {
  to: string;
  professionalName: string;
  businessName: string;
  password: string;
  loginUrl: string;
}

export async function sendWelcomeEmail(params: SendWelcomeParams) {
  const { to, professionalName, businessName, password, loginUrl } = params;

  const html = htmlCorreoBienvenida({
    preencabezado: `${esc(businessName)} te dio acceso. Aquí van tus datos para entrar.`,
    etiqueta: "Ya eres del equipo",
    titulo: `¡Qué bueno tenerte, ${esc(String(professionalName).trim().split(/\s+/)[0])}!`,
    bajada: `<strong style="color:#FFFFFF;">${esc(businessName)}</strong> te agregó como profesional en re-booking.`,
    email: to,
    clave: password,
    boton: { texto: "Iniciar sesión", url: loginUrl },
    notaBoton: "Te recomendamos cambiar tu contraseña después del primer ingreso.",
    pasos: [
      ["Entra a tu cuenta", "Usa el correo y la contraseña de arriba."],
      ["Revisa tu agenda", "Ahí ves tus citas del día y las que vienen."],
      ["Sigue tu trabajo", "Registra tus atenciones y revisa cuánto llevas."],
    ],
  });

  try {
    const resend = getResendClient();
    await resend.emails.send({
      from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
      to,
      subject: `${professionalName}, te dieron acceso a ${businessName} en re-booking`,
      html,
    });
    return { success: true };
  } catch (error: any) {
    console.error("Error sending welcome email:", error);
    return { success: false, error: error.message };
  }
}

// ==================== NEW APPOINTMENT EMAIL FOR THE BARBER ====================
// Sent to the professional (not the client) whenever a new appointment is booked for
// them — by reception, by the public booking link, or via a paid deposit. This is the
// email companion to the push notification, so a barber gets word even if they never
// enabled browser notifications (Vicente's case).

interface SendBarberNewAppointmentParams {
  to: string;              // barber's email
  barberName: string;
  clientName: string;
  serviceName: string;
  date: Date;
  businessName?: string | null;
  businessLogoUrl?: string | null;
}

// Apagado: el profesional ya recibe el aviso de cita nueva por la app (push), y este correo gastaba la cuota de Resend.
// Para volver a enviarlo basta poner esta constante en true.
const ENVIAR_CORREO_CITA_NUEVA_AL_PROFESIONAL = false;

export async function sendBarberNewAppointment(params: SendBarberNewAppointmentParams) {
  if (!ENVIAR_CORREO_CITA_NUEVA_AL_PROFESIONAL) return;
  const { to, barberName, clientName, serviceName, date, businessName, businessLogoUrl } = params;

  const dateStr = new Date(date).toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
  const timeStr = horaAmPm(new Date(date).toISOString().slice(11, 16));
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://re-booking.cl";

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width" /></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background-color: #F5F7FA; margin: 0; padding: 20px;">
  <div style="max-width: 480px; margin: 0 auto; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.08);">
    <div style="background: linear-gradient(135deg, #0F8B8D, #2EC4B6); padding: 28px 24px; text-align: center;">
      <img src="https://re-booking.cl/logo-horizontal-white.png" alt="re-booking" style="height: 30px; max-width: 220px; object-fit: contain; margin-bottom: 12px;" />
      <h1 style="color: white; margin: 0; font-size: 20px;">Nueva cita agendada</h1>
      ${businessLogoUrl ? `<div style="display: inline-block; background: #ffffff; border-radius: 12px; padding: 8px 14px; margin-top: 14px;"><img src="${businessLogoUrl}" alt="${businessName || "Logo"}" style="height: 34px; max-width: 160px; object-fit: contain; display: block;" /></div>` : ""}
    </div>
    <div style="padding: 28px 24px;">
      <p style="color: #1F2937; font-size: 15px; margin: 0 0 20px;">Hola <strong>${barberName}</strong>, te agendaron una nueva cita:</p>

      <div style="background: #F5F7FA; border-radius: 12px; padding: 20px; margin-bottom: 24px; text-align: center;">
        <p style="color: #0F8B8D; font-size: 30px; font-weight: bold; margin: 0 0 4px;">${timeStr}</p>
        <p style="color: #6B7280; font-size: 14px; margin: 0 0 16px; text-transform: capitalize;">${dateStr}</p>
        <div style="border-top: 1px solid #E5E7EB; padding-top: 14px;">
          <p style="color: #6B7280; font-size: 13px; margin: 4px 0;">Cliente: <strong style="color: #1F2937;">${clientName}</strong></p>
          <p style="color: #6B7280; font-size: 13px; margin: 4px 0;">Servicio: <strong style="color: #1F2937;">${serviceName}</strong></p>
        </div>
      </div>

      <a href="${appUrl}/dashboard/mi-agenda" style="display: block; text-align: center; background: #0F8B8D; color: white; padding: 13px 24px; border-radius: 12px; text-decoration: none; font-weight: 600; font-size: 14px;">
        Ver mi agenda
      </a>
    </div>
  </div>
</body>
</html>`;

  try {
    const resend = getResendClient();
    await resend.emails.send({
      from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
      to,
      subject: `Nueva cita: ${clientName} el ${dateStr} a las ${timeStr}`,
      html,
    });
    return { success: true };
  } catch (error: any) {
    console.error("Error sending barber new-appointment email:", error);
    return { success: false, error: error.message };
  }
}

// ==================== SOLICITUD DE INSUMOS (para el administrador) ====================
// Recepcion levanta la solicitud y esto le llega por correo al administrador (o al correo que el admin eligio).
const escHtml = (v: unknown) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

interface SendSupplyRequestParams {
  to: string;
  businessName: string;
  requestedBy: string;
  date: Date;
  items: Array<{ name: string; currentStock: number | null; toBuy: number; isOther?: boolean }>;
  notes?: string | null;
}

export async function sendSupplyRequestEmail(params: SendSupplyRequestParams) {
  const { to, businessName, requestedBy, date, items, notes } = params;
  const fecha = date.toLocaleDateString("es-CL", { timeZone: "America/Santiago", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const rows = items.map((i) => `
        <tr>
          <td style="padding: 10px 8px; border-bottom: 1px solid #F3F4F6; color: #1F2937; font-size: 14px;">${escHtml(i.name)}${i.isOther ? ' <span style="color:#9CA3AF;font-size:11px;">(otro producto)</span>' : ""}</td>
          <td style="padding: 10px 8px; border-bottom: 1px solid #F3F4F6; color: #6B7280; font-size: 14px; text-align: center;">${i.currentStock === null ? "-" : escHtml(i.currentStock)}</td>
          <td style="padding: 10px 8px; border-bottom: 1px solid #F3F4F6; color: #0F8B8D; font-size: 14px; font-weight: 700; text-align: center;">${escHtml(i.toBuy)}</td>
        </tr>`).join("");

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width" /></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background-color: #F5F7FA; margin: 0; padding: 20px;">
  <div style="max-width: 560px; margin: 0 auto; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.08);">
    <div style="background: linear-gradient(135deg, #0F8B8D, #2EC4B6); padding: 28px 24px;">
      <h1 style="color: white; margin: 0; font-size: 20px;">Solicitud de insumos</h1>
      <p style="color: rgba(255,255,255,0.85); margin: 6px 0 0; font-size: 13px;">${escHtml(businessName)} · ${escHtml(fecha)}</p>
    </div>
    <div style="padding: 24px;">
      <p style="color: #6B7280; font-size: 13px; margin: 0 0 16px;">Solicitada por <strong style="color:#1F2937;">${escHtml(requestedBy)}</strong></p>
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr>
            <th style="text-align: left; padding: 8px; color: #9CA3AF; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">Insumo</th>
            <th style="text-align: center; padding: 8px; color: #9CA3AF; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">Existencias</th>
            <th style="text-align: center; padding: 8px; color: #9CA3AF; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">A solicitar</th>
          </tr>
        </thead>
        <tbody>${rows}
        </tbody>
      </table>
      ${notes ? `<p style="color:#6B7280;font-size:13px;margin:16px 0 0;"><strong style="color:#1F2937;">Nota:</strong> ${escHtml(notes)}</p>` : ""}
    </div>
    <div style="border-top: 1px solid #F3F4F6; padding: 14px 24px; text-align: center;">
      <p style="color: #9CA3AF; font-size: 11px; margin: 0;">re-booking · Esta solicitud también queda en tu Dashboard hasta que la borres.</p>
    </div>
  </div>
</body>
</html>`;

  try {
    const resend = getResendClient();
    const { error } = await resend.emails.send({
      from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
      to,
      subject: `Solicitud de insumos · ${businessName}`,
      html,
    });
    // Resend no lanza excepción cuando rechaza el envío: devuelve { error }.
    if (error) {
      console.error("Error sending supply request email:", error);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (error: any) {
    console.error("Error sending supply request email:", error);
    return { success: false, error: error.message };
  }
}


// ==================== AVISO DE BOLETA DE HONORARIOS (al profesional) ====================
// El administrador avisa a cada profesional por comision con retencion cuanto debe emitir en el SII.
interface SendHonorariosNoticeParams {
  to: string;
  name: string;
  businessName: string;
  businessLogoUrl?: string | null;
  monthLabel: string;   // "Octubre 2026"
  gross: number;        // monto de la boleta de honorarios
  rate: number;         // % de retencion
  retention: number;
  net: number;
}

export async function sendHonorariosNotice(p: SendHonorariosNoticeParams) {
  const money = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;
  const rate = String(p.rate).replace(".", ",");
  const html = mailShell({
    label: "Boleta de honorarios",
    businessLogoUrl: p.businessLogoUrl,
    inner: `
      <p style="font-size:15px;color:#111827;margin:8px 0 16px;">Hola <strong>${escHtml(p.name)}</strong>,</p>
      <p style="font-size:14px;color:#374151;line-height:1.6;margin:0 0 18px;">Para cerrar <strong>${escHtml(p.monthLabel)}</strong> en <strong>${escHtml(p.businessName)}</strong>, debes emitir tu boleta de honorarios en el SII por el siguiente monto:</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:18px;">
        ${mailRow("Boleta de honorarios a emitir", money(p.gross), true)}
        ${mailRow(`Retención ${rate}%`, `-${money(p.retention)}`)}
        ${mailRow("Recibes", money(p.net))}
      </table>
      <p style="font-size:13px;color:#6B7280;line-height:1.6;margin:0;">Cuando la emitas, envía el número de folio a la administración de ${escHtml(p.businessName)} para registrarla. Este aviso es informativo.</p>`,
  });
  try {
    const resend = getResendClient();
    const { error } = await resend.emails.send({
      from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>",
      to: p.to,
      subject: `Tu boleta de honorarios de ${p.monthLabel} - ${p.businessName}`,
      html,
    });
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}


// Membresías: correo para agendar la siguiente hora (N días después de la visita).
export async function sendMembershipBookingReminder(p: { to: string; name: string; businessName: string; businessLogoUrl?: string | null; planName: string; quedan: number; link: string }) {
  const html = mailShell({
    label: "Tu membresía",
    businessLogoUrl: p.businessLogoUrl,
    inner: `
      <p style="font-size:15px;color:#111827;margin:8px 0 16px;">Hola <strong>${escHtml(p.name)}</strong>,</p>
      <p style="font-size:14px;color:#374151;line-height:1.6;margin:0 0 18px;">Te quedan <strong>${p.quedan} ${p.quedan === 1 ? "sesión" : "sesiones"}</strong> de tu membresía <strong>${escHtml(p.planName)}</strong> en ${escHtml(p.businessName)}. Agenda tu próxima hora con tu correo y tu código de cliente:</p>
      <p style="text-align:center;margin:0 0 18px;"><a href="${escHtml(p.link)}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:14px 28px;border-radius:14px;">Agendar mi hora</a></p>
      <p style="font-size:12px;color:#6B7280;line-height:1.6;margin:0;">Si ya agendaste, ignora este correo.</p>`,
  });
  try {
    const { error } = await getResendClient().emails.send({ from: process.env.EMAIL_FROM || "re-booking <no-reply@re-booking.cl>", to: p.to, subject: `Agenda tu próxima hora - ${p.businessName}`, html });
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}
