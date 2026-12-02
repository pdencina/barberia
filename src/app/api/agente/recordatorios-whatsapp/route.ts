import { tokenDeNegocio } from "@/lib/agente/token-meta";
import { variablesPlantillaRecordatorio } from "@/lib/agente/plantilla-recordatorio";
import { getClientColorTheme } from "@/lib/client-theme";
import { crearManejadorRecordatorios, crearRepositorioRecordatorios } from "@/lib/agente/recordatorios-whatsapp";
import { crearAutorizadorInformeProgramado } from "@/lib/agente/informe-programado";
import { enviarPlantilla, verificarConfiguracionWhatsApp } from "@/lib/agente/whatsapp-meta";
import { createAdminSupabase } from "@/lib/supabase/server";
import { getQuotaStatus, tryConsumeQuota } from "@/lib/message-quota";
import { hayCreditos, tryConsumirCreditos } from "@/lib/wa-credits";
import { sendAppointmentReminder } from "@/lib/resend";
import { telefonoDeCita } from "@/lib/contacto-negocio";
import { parseWallClock } from "@/lib/wallclock";

export const dynamic = "force-dynamic";
export const GET = crearManejadorRecordatorios({
  configuracion: () => verificarConfiguracionWhatsApp(process.env),
  autorizar: crearAutorizadorInformeProgramado(), // Reutiliza verifyCron, también para dryRun.
  // Coordinado con /api/cron/reminders: este omite a los negocios con el agente encendido, así que no hay doble aviso.
  // Interruptor global en Vercel: solo con AGENTE_RECORDATORIOS_ENVIO=1 se envía de verdad; sin él solo funciona dryRun.
  permitirEnvio: process.env.AGENTE_RECORDATORIOS_ENVIO === "1",
  crearDependencias: () => {
    const db = createAdminSupabase();
    return {
      repo: crearRepositorioRecordatorios(db), ahora: Date.now,
      sal: process.env.AGENTE_CONTACT_HASH_SALT ?? "",
      tieneCuota: async (tenant, canal) => {
        // Con créditos de WhatsApp activos para el negocio, el envío por la API de Meta se mide en créditos; si no, rige el cupo antiguo.
        if (canal === "whatsapp") { const c = await hayCreditos(tenant, "utility", db); if (c !== null) return c; }
        const status = await getQuotaStatus(tenant, canal);
        return !!status && (status.remaining === null || status.remaining > 0);
      },
      consumirCuota: async (tenant, canal, citaId) => {
        if (canal === "whatsapp") { const c = await tryConsumirCreditos(tenant, "utility", citaId, db); if (c !== null) return c; }
        return tryConsumeQuota(tenant, canal, "reminder", citaId);
      },
      enviarWhatsApp: async (negocio, cita, para) => enviarPlantilla({
        para, plantilla: process.env.WHATSAPP_REMINDER_TEMPLATE ?? "",
        idioma: process.env.WHATSAPP_REMINDER_LANGUAGE ?? "",
        variables: variablesPlantillaRecordatorio(cita),
      }, {
        token: await tokenDeNegocio(db, cita.tenant_id), version: process.env.WHATSAPP_API_VERSION ?? "",
        phone_number_id: negocio.phoneNumberId,
        fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(5000) }),
      }),
      enviarCorreo: async cita => {
        if (!cita.client?.email) return { estado: "fallido" };
        await sendAppointmentReminder({
          colorTheme: await getClientColorTheme(createAdminSupabase(), (cita as any).tenant_id),
          to: cita.client.email, clientName: cita.client.name,
          barberName: cita.barber?.name ?? "Tu profesional",
          serviceName: cita.services.map(s => s.service?.name).filter(Boolean).join(", ") || "Servicio",
          date: parseWallClock(cita.start_time), appointmentId: cita.id,
          businessPhone: await telefonoDeCita(createAdminSupabase(), cita.id),
        });
        // HECHO: resend.ts:457-465 descarta la respuesta del proveedor y devuelve void.
        // No inventar aceptación: no reintentar; Claude debe exponer el resultado verificado.
        return { estado: "incierto" };
      },
    };
  },
});
