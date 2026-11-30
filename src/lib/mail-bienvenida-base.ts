// Diseño de los correos de bienvenida (negocio nuevo y profesional nuevo), con la misma identidad de /suscribirse.
// Solo tablas y estilos en linea; el degradado tiene un color solido de respaldo para los correos que no lo soportan (Outlook).
import { bloqueDescargaApps } from "@/lib/app-links";

export const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FUENTE = "'Plus Jakarta Sans',-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const TITULO = `'Bricolage Grotesque',${FUENTE}`;

export interface CorreoBienvenida {
  preencabezado: string;
  etiqueta: string;
  titulo: string; // ya escapado
  bajada: string; // ya escapado (admite <strong>)
  email: string;
  clave: string;
  plan?: string;
  boton: { texto: string; url: string };
  notaBoton: string;
  pasos: Array<[titulo: string, detalle: string]>;
}

export function htmlCorreoBienvenida(c: CorreoBienvenida): string {
  const dato = (nombre: string, valor: string, clave = false) => `<tr><td style="padding:12px 20px;border-top:1px solid #DCEBE9;">
            <div style="font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#6B7F7D;font-weight:700;">${nombre}</div>
            <div style="margin-top:4px;font-size:${clave ? 22 : 15}px;font-weight:${clave ? 800 : 700};color:${clave ? "#0A6E6B" : "#10201F"};word-break:break-all;${clave ? "font-family:'SFMono-Regular',Menlo,Consolas,monospace;letter-spacing:0.04em;" : ""}">${valor}</div>
          </td></tr>`;
  const pasos = c.pasos.map(([t, d], i) => `<tr>
          <td width="44" valign="top" style="padding:0 0 16px;"><div style="width:32px;height:32px;line-height:32px;border-radius:16px;background:${i === 0 ? "#FFC857" : "#E3F3F1"};color:#10201F;font-weight:800;font-size:14px;text-align:center;">${i + 1}</div></td>
          <td valign="top" style="padding:0 0 16px;"><div style="font-size:15px;font-weight:700;color:#10201F;">${t}</div><div style="font-size:13px;line-height:1.55;color:#5C6E6C;margin-top:2px;">${d}</div></td>
        </tr>`).join("");
  const forma = (estilo: string) => `<span style="display:inline-block;vertical-align:middle;margin:0 6px;font-size:0;line-height:0;${estilo}">&nbsp;</span>`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@700;800&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>:root{color-scheme:light only;supported-color-schemes:light only;}@media (max-width:480px){.rb-lado{padding-left:22px!important;padding-right:22px!important}.rb-titulo{font-size:30px!important}}</style>
</head>
<body bgcolor="#EAF4F3" style="margin:0;padding:0;background:#EAF4F3;font-family:${FUENTE};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${c.preencabezado}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EAF4F3" style="background:#EAF4F3;">
  <tr><td align="center" style="padding:28px 12px;">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="width:100%;max-width:560px;background:#FFFFFF;border-radius:24px;overflow:hidden;">
      <tr><td class="rb-lado" align="center" bgcolor="#0A4F4D" style="background:#0A4F4D;background-image:linear-gradient(145deg,#06302F 0%,#0A6E6B 60%,#14B8A6 100%);padding:34px 36px 40px;border-radius:24px 24px 0 0;">
        <img src="https://www.re-booking.cl/logo-horizontal-white.png" alt="re-booking" height="30" style="display:block;margin:0 auto;height:30px;width:auto;max-width:220px;border:0;">
        <div style="margin:26px 0 18px;">${forma("width:12px;height:12px;border-radius:8px;background:#FFC857;")}${forma("width:16px;height:16px;border-radius:5px;border:3px solid #5FE0D0;")}${forma("width:30px;height:6px;border-radius:6px;background:#FFFFFF;")}${forma("width:14px;height:14px;border-radius:10px;border:3px solid #FFC857;")}${forma("width:12px;height:12px;border-radius:3px;background:#5FE0D0;")}</div>
        <span style="display:inline-block;background:#FFC857;color:#10201F;font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;padding:6px 14px;border-radius:20px;">${c.etiqueta}</span>
        <h1 class="rb-titulo" style="margin:16px 0 0;font-family:${TITULO};font-size:38px;line-height:1.1;font-weight:800;color:#FFFFFF;">${c.titulo}</h1>
        <p style="margin:12px auto 0;max-width:420px;font-size:15px;line-height:1.6;color:#DDF5F1;">${c.bajada}</p>
      </td></tr>
      <tr><td class="rb-lado" style="padding:30px 36px 8px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F4FAF9" style="background:#F4FAF9;border:1px solid #DCEBE9;border-radius:18px;">
          <tr><td style="padding:16px 20px 12px;font-family:${TITULO};font-size:17px;font-weight:800;color:#10201F;">Tus datos para entrar</td></tr>
          ${dato("Correo", esc(c.email))}
          ${dato("Contraseña temporal", esc(c.clave), true)}
          ${c.plan ? dato("Tu plan", esc(c.plan)) : ""}
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;">
          <tr><td align="center" bgcolor="#0A6E6B" style="background:#0A6E6B;border-radius:14px;">
            <a href="${esc(c.boton.url)}" style="display:block;padding:17px 24px;color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:800;">${c.boton.texto} &rarr;</a>
          </td></tr>
        </table>
        <p style="margin:12px 0 0;text-align:center;font-size:12px;color:#6B7F7D;">${c.notaBoton}</p>
      </td></tr>
      <tr><td class="rb-lado" style="padding:24px 36px 0;">
        <div style="font-family:${TITULO};font-size:20px;font-weight:800;color:#10201F;margin-bottom:16px;">Empieza en 3 pasos</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${pasos}</table>
      </td></tr>
      <tr><td class="rb-lado" style="padding:0 36px 30px;">${bloqueDescargaApps()}</td></tr>
      <tr><td align="center" bgcolor="#06302F" style="background:#06302F;padding:20px 24px;border-radius:0 0 24px 24px;">
        <p style="margin:0;font-size:13px;font-weight:700;color:#FFFFFF;">Todo tu negocio. Un solo sistema.</p>
        <p style="margin:6px 0 0;font-size:12px;"><a href="https://www.re-booking.cl" style="color:#5FE0D0;text-decoration:none;">re-booking.cl</a></p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}
