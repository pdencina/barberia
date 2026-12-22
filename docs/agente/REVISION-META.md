# Revisión de Meta (App Review) — textos para pegar

App: Re-booking (1621818342757956). Revisar cada respuesta antes de enviarla: son declaraciones tuyas.

## whatsapp_business_messaging (pegar en inglés)
Re-booking is a booking platform for barbershops and salons in Chile. Each business connects its own WhatsApp number through Embedded Signup. We use whatsapp_business_messaging to receive messages that customers send to that business and to reply to them: opening hours, prices, available times, booking confirmations, appointment reminders and questions about the business' courses. Replies are only sent to people who wrote first or who have an appointment with the business. Customers can opt out at any time.

## whatsapp_business_management (pegar en inglés)
We use whatsapp_business_management to finish the Embedded Signup of each business: read the WhatsApp Business Account and phone number shared with our app, subscribe our webhooks and manage the message templates used for appointment reminders and confirmations. We do not access accounts that were not shared by their owner.

## Instrucciones para revisores (inglés)
1. Open https://www.re-booking.cl and log in with the test account provided below.
2. Go to "Configuración" and click "Conectar WhatsApp". Complete Meta's Embedded Signup window.
3. From another phone, send "Hola" to the connected number. The assistant replies with its menu.
4. Send "¿Cuánto cuesta un corte?" and check the automatic reply.
5. In Re-booking, open the WhatsApp conversations screen to see the exchange.

Cuenta de prueba: la creas tú y pegas el usuario y la clave directo en Meta (no en este archivo ni en el chat).

## Video (un video por permiso; grabar la pantalla)
No hace falta un número nuevo (guía de Meta, revisada el 22 dic 2026):
- Messaging: enviar un mensaje desde Re-booking (número ya conectado) y mostrarlo llegando en WhatsApp, en el celular o en WhatsApp Web.
- Management: crear una plantilla de mensaje desde Re-booking o desde el Administrador de WhatsApp.
- No juntar los dos en un mismo video. Capturas de pantalla no sirven.

## Datos para "Tratamiento de datos" (confirmar antes de contestar)
- Proveedores que procesan datos: Vercel (servidor), Supabase (base de datos), Anthropic (redacta respuestas con IA), Resend (correos).
- Responsable: la empresa verificada RE-BOOKING SpA. País: Chile.
- Conversaciones guardadas: se borran a los 14 días, solo si el negocio activó guardarlas.
- Solicitudes de autoridades: responder solo lo que de verdad exista como procedimiento interno.

## Antes de activar la coexistencia
- En Webhooks de la app, suscribir el campo `smb_message_echoes` (además de `messages`).
- Apagar en el teléfono el saludo y el mensaje de ausencia: no se sabe si generan aviso y podrían callar al agente.
- Meta exige sincronizar el historial dentro de las 24 h de conectar; Re-booking aún no lo hace. Revisar antes de conectar el número real.
