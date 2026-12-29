# Cómo conectan otros negocios su agente con su WhatsApp (29 dic 2026)
Páginas abiertas: las de Meta (coexistencia, precios y alta de clientes), Wati, respond.io, SendPulse y AgendaPro. ManyChat bloquea la lectura automática: lo suyo, y lo de Fresha y Booksy, viene de resúmenes de búsqueda.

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
| Producto | Pasos y requisitos | Si alguien responde desde el celular | Costo y quién paga a Meta | Ojo |
|---|---|---|---|---|
| [ManyChat](https://help.manychat.com/hc/en-us/articles/19006109300508) (sin abrir) | Ajustes, WhatsApp, Conectar, código en la app | En su [comunidad](https://community.manychat.com/general-q-a-43/automation-not-stopping-in-whatsapp-coexistence-mode-7914) reportan que el bot **no** se detiene | ManyChat lo cobra de la billetera del cliente, sin recargo (según su ayuda, por resumen) | Hay que apagar las respuestas automáticas de la app |
| [Wati](https://support.wati.io/en/articles/11822421) (dic 2026) | 6 a 9 pasos. Portafolio de Meta y app 2.24.17 | No lo dice | Wati factura los mensajes; pide **no** poner tarjeta directa en Meta | Los grupos no se sincronizan; abrir la app cada 14 días |
| [respond.io](https://respond.io/help/whatsapp/whatsapp-coexistence) | 4 pasos. Meta revisa antigüedad y calidad de la cuenta | El mensaje aparece, pero no activa automatizaciones | Lo de la app no paga WhatsApp; esos contactos sí cuentan para el plan | No trae contactos ni historial; abrir la app cada 14 días |
| [SendPulse](https://sendpulse.com/knowledge-base/chatbot/whatsapp/coexistence) (oct 2026) | Unas 6 pantallas con QR, desde un computador | Aparece en SendPulse; no dice si el bot se calla | SendPulse cobra según su tarifa | Llamadas, catálogo y grupos solo en la app; se cierran los demás equipos |
| [AgendaPro](https://agendapro.com/es/ia-para-agendar-citas) | «Conecta tu WhatsApp»; no publica los pasos | No lo dice | No lo dice | Solo hay páginas comerciales |
| [Fresha](https://www.fresha.com/for-business/features/ai-concierge) y [Booksy](https://biz.booksy.com/en-us/features/ai-receptionist) (sin abrir) | Booksy (beta) desvía **llamadas** | No aplica | No confirmado | Sin paso a paso para WhatsApp |

Ninguno publica cuántos minutos demora la conexión completa.

## Cuánto cobra Meta (cambió el 1 de octubre de 2026)
Fuente: [precios de Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) y [mensajes sin plantilla](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/non-template-messages/).
1. Las respuestas normales del agente («mensajes de servicio») **ya no son gratis**: cada número tiene **1.000 entregadas gratis al mes** y desde ahí Meta cobra cada una, al mismo precio que un mensaje de utilidad.
2. Las plantillas de utilidad (recordatorios) se cobran siempre, también dentro de las 24 horas. Antes ahí eran gratis.
3. **Sin tarjeta cargada en Meta, al pasar las 1.000 gratis las respuestas dejan de llegar.**
4. Quien escribe desde un anuncio a WhatsApp abre una ventana sin cobro de hasta 7 días desde que el negocio responde.
5. Cada negocio conectado debe [agregar su tarjeta](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-customers-as-a-tech-provider) en WhatsApp Manager > Agregar método de pago. Es el último paso y lo hace el negocio.
6. Chile tiene tarifa propia en pesos. El monto no lo pudimos confirmar: está en un archivo para descargar en la página de precios. El 1 de enero de 2027 hay tarifas nuevas.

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
5. Detectar si el número se desconectó: Meta avisa por `account_update` con `PARTNER_REMOVED` (por ejemplo, tras unos 14 días sin abrir la app). Hoy re-booking no lo lee.
6. Plantillas de recordatorio y confirmación en la cuenta de cada negocio.
7. Que el agente parta apagado al conectar: hoy queda encendido, porque el traspaso de chats anteriores lo necesita. El botón ahora lo avisa.

**Hecho el 29 dic:** los avisos antes de conectar y el paso de la tarjeta ya salen en el botón y en Preguntas del agente > «Empezar». Las páginas de Meta que leímos no excluyen a Chile. El botón ya manda los valores que muestra el ejemplo oficial de coexistencia.
