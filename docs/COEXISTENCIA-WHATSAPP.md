# Coexistencia de WhatsApp (app WhatsApp Business + agente por API en el mismo número)

Estado: **preparada, apagada**. Sin la variable de abajo, «Conectar WhatsApp» funciona igual que antes (registro normal: el número sale de la app).

## Qué cambia en el código
- `src/components/agente/conectar-whatsapp.tsx`: con `NEXT_PUBLIC_META_ES_COEXISTENCIA=1` la ventana de Meta se abre con `featureType: "whatsapp_business_app_onboarding"`. Meta muestra un QR que se escanea con la app WhatsApp Business del celular; el número **queda en la app** y el agente atiende por la API a la vez. El historial de chats se sincroniza.
- Antes de abrir Meta se pide confirmación: si el negocio ya tiene un número conectado, el nuevo pasa a ser el principal y el anterior deja de atender por el agente.
- `src/app/api/agente/conectar-whatsapp/route.ts`: si el negocio ya tiene otro número activo y no llega `reemplazar: true`, responde 409 (no se cambia nada).

## Antes de activarlo (lo hace Nico/Pablo en Meta y Vercel)
1. En la configuración de Embedded Signup de la app Re-booking («Conectar WhatsApp re-booking», ID 1060499937074309) debe estar habilitada la coexistencia / el onboarding de la app WhatsApp Business. Sin eso Meta rechaza el `featureType`.
2. La app Re-booking necesita acceso avanzado a `whatsapp_business_management` y `whatsapp_business_messaging` (App Review / Tech Provider).
3. Variables en Vercel (Production): `NEXT_PUBLIC_META_APP_ID`, `NEXT_PUBLIC_META_ES_CONFIG_ID`, `NEXT_PUBLIC_META_ES_COEXISTENCIA=1`, `WHATSAPP_APP_SECRET`, `WHATSAPP_API_VERSION`, `SECRET_BOX_KEY`.
4. Confirmar que la coexistencia está disponible para números de Chile.

## Cómo probar (primero en Preview, nunca directo en producción)
1. Celular del número con la app **WhatsApp Business actualizada**, abierta y con señal.
2. Configuración → «Conectar WhatsApp» → aceptar el aviso → escanear el QR con la app → aceptar.
3. Escribir al número desde otro teléfono: debe contestar el agente y el chat debe verse también en la app.
4. Responder a mano desde la app: el agente no debe pisar esa respuesta (revisar el comportamiento antes de dejarlo en producción).

## Riesgos conocidos
- Meta revisa de nuevo el nombre visible; puede rechazarlo (pasó con «Estudio Levels»).
- La app WhatsApp Business debe abrirse al menos cada 14 días o se desconecta la sincronización.
- Algunas funciones de la app se limitan (listas de difusión, mensajes temporales).
- El token que se guarda es **por negocio** y se usa para todos sus números: al reemplazar el número principal, el anterior deja de atender. Si hace falta mantener dos números en cuentas distintas, hay que cambiar eso antes.
- Con el agente y la app contestando a la vez, apagar el mensaje de saludo/ausencia de la app para que no se pisen.
