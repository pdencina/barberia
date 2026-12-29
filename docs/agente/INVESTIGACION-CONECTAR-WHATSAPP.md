# Cómo conectan otros negocios su agente con su WhatsApp (29 dic 2026)
Leída completa: la página oficial de Meta sobre coexistencia. Lo demás viene de resúmenes de búsqueda de los centros de ayuda: sirve de guía, pero no se abrió página por página.

## En simple
Casi todos hacen lo mismo: el dueño aprieta **Conectar**, entra con su Facebook (o escanea un QR), confirma en su app WhatsApp Business y queda con **el mismo número en el celular y en el agente** («coexistencia»). No se cambia de número ni se compra un chip.

## Qué exige Meta hoy ([página oficial](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users/), actualizada el 7 dic 2026)
1. Quien ofrece el servicio (re-booking) debe ser proveedor de tecnología o socio de soluciones.
2. El negocio usa la app **WhatsApp Business** 2.24.17 o posterior (no el WhatsApp normal).
3. Se pueden traer hasta 6 meses de chats. Hay **24 horas** para pedirlo; si no, hay que conectar de nuevo.
4. Lo que se escribe desde el celular sigue gratis. Lo que manda el agente sigue los precios de la API.
5. Los chats escritos justo antes de conectar no abren la ventana de 24 horas: ahí solo sirve una plantilla.
6. Las versiones 2 y 3 del registro quedaron obsoletas el 15 de octubre de 2026; lo que las pida corre como versión 4.

**Qué se pierde:** listas de difusión (quedan de solo lectura), mensajes temporales, fotos de una sola vista y ubicación en vivo en chats de a dos. WhatsApp Web se desvincula y hay que volver a vincularlo. Los grupos siguen en el celular, pero el agente no los ve.

## Cómo lo hace cada producto
| Producto | Pasos | Si alguien responde desde el celular | Costo y quién paga a Meta | Ojo |
|---|---|---|---|---|
| [ManyChat](https://help.manychat.com/hc/en-us/articles/19006109300508-Connect-your-WhatsApp-number-to-Manychat-with-Coexistence-BETA) | Ajustes, WhatsApp, Conectar, código en la app | En su [comunidad](https://community.manychat.com/general-q-a-43/automation-not-stopping-in-whatsapp-coexistence-mode-7914) reportan que el bot **no** se detiene; solo si se responde desde ManyChat | No confirmado | Piden revisar las respuestas automáticas de la app: chocan con el bot |
| [Wati](https://support.wati.io/en/articles/11822421-how-to-connect-your-whatsapp-number-to-wati-via-whatsapp-coexistence-coex) | 5 pasos y un QR; pregunta si traer los chats | No confirmado | No confirmado | Puede perderse la insignia de verificación pagada de la app |
| [respond.io](https://respond.io/help/whatsapp/whatsapp-coexistence) | Agregar canal, Conectar app, entrar con Facebook | No confirmado | Lo de la app sigue gratis; quién paga la API, no confirmado | Hay que abrir la app al menos cada 14 días o se desconecta |
| [SendPulse](https://sendpulse.com/knowledge-base/chatbot/whatsapp/coexistence) | Conectar WhatsApp en «Manage bots» | No confirmado | Paga el negocio por lo que se manda por la API, [aparte del plan](https://sendpulse.com/pricing/messengers) | Cierra WhatsApp Web en los demás equipos |
| [Fresha](https://www.fresha.com/for-business/features/ai-concierge) y [Booksy](https://biz.booksy.com/en-us/features/ai-receptionist) | Mantienen el número; Booksy (beta) desvía **llamadas** | No aplica | No confirmado | No encontramos un paso a paso para WhatsApp |
| AgendaPro | No encontramos documentación pública | | | |

## Qué conviene para re-booking
1. **Coexistencia con el número de siempre**, y que la cuenta y la tarjeta de Meta sean del negocio (ya decidido: Nico nunca paga lo de otro).
2. **Que el agente se calle cuando responde una persona desde el celular.** re-booking ya lo hace (`eco-telefono.ts`): es mejor que lo que reportan en ManyChat.
3. Pedir solo lo mínimo: apretar Conectar y confirmar en el celular. Lo demás (servicios, precios, horarios) ya está en re-booking.
4. Avisar antes de conectar: usar WhatsApp Business actualizado, apagar sus respuestas automáticas, volver a vincular WhatsApp Web y abrir la app al menos cada 14 días.

## Nuestro botón «Conectar WhatsApp» (oculto): qué tiene y qué falta
**Tiene:** ventana de Meta, coexistencia con el valor correcto, permiso cifrado por negocio, pedido de los chats anteriores apenas conecta, y no deja usar el mismo número en dos negocios.

**Falta:**
1. Aprobación de Meta (revisión enviada el 26 dic 2026). No se tocó.
2. En Vercel: `NEXT_PUBLIC_META_APP_ID`, `NEXT_PUBLIC_META_ES_CONFIG_ID` y `NEXT_PUBLIC_META_ES_COEXISTENCIA=1`.
3. Confirmar en Meta la suscripción a `history`, `smb_app_state_sync`, `smb_message_echoes` y `account_update`.
4. Probar la ventana con la versión 4 (hoy el botón pide la configuración antigua y Meta la corre como v4).
5. Avisos antes de conectar (punto 4 de arriba) y detectar si el número se desconectó.
6. Plantillas de recordatorio y confirmación en la cuenta de cada negocio.
7. No confirmado: si Chile tiene alguna restricción y en qué paso el negocio agrega su tarjeta. Se ve en la primera prueba real.
