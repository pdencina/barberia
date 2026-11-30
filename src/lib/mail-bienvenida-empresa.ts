// Correo de bienvenida con las credenciales de una EMPRESA nueva (la crea Super admin o se registra sola desde /suscribirse).
// Una sola plantilla con el diseño de mail-bienvenida-base.ts
// (incluye los links de descarga de la app).
import { esc, htmlCorreoBienvenida } from "@/lib/mail-bienvenida-base";

export interface DatosBienvenidaEmpresa {
  adminName: string;
  businessName: string;
  adminEmail: string;
  tempPassword: string;
  planLine: string;   // ej. «Pro (15 días gratis)»
  appUrl: string;
}

export function htmlBienvenidaEmpresa(d: DatosBienvenidaEmpresa): string {
  const negocio = esc(d.businessName);
  return htmlCorreoBienvenida({
    preencabezado: `Tu cuenta de ${negocio} ya está lista. Aquí van tus datos para entrar.`,
    etiqueta: "Cuenta lista",
    titulo: `¡Te damos la bienvenida, ${esc(d.adminName === d.businessName ? d.adminName : String(d.adminName).trim().split(/\s+/)[0])}!`,
    bajada: `La cuenta de <strong style="color:#FFFFFF;">${negocio}</strong> ya está creada. Solo falta que entres.`,
    email: d.adminEmail,
    clave: d.tempPassword,
    plan: d.planLine,
    boton: { texto: "Ingresar a mi cuenta", url: `${d.appUrl}/login` },
    notaBoton: "Al ingresar por primera vez te pediremos crear tu propia contraseña.",
    pasos: [
      ["Entra y crea tu contraseña", "Usa el correo y la contraseña temporal de arriba."],
      ["Carga tus servicios y tu equipo", "El sistema te va mostrando qué te falta, paso a paso."],
      ["Comparte tu link de reservas", "Ponlo en Instagram y WhatsApp para que tus clientes agenden solos."],
    ],
  });
}
