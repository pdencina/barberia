# Oti inteligente (29 dic. 2026)

**Qué es:** cuando las reglas de Oti no alcanzan, una IA entiende el pedido y lo resuelve en el chat con 17 herramientas acotadas. Apagado por defecto en todos los negocios (migración 230).

## Cómo funciona
1. `src/lib/oti/ia/ruta.ts` decide: las reglas primero (gastos, notas, cifras, cerrar días); citas, horas sueltas y lo que no se entiende van a la IA.
2. `motor.ts` conversa con el modelo (máximo 6 vueltas). `herramientas.ts` es la lista única de lo que puede pedir y qué rol la recibe.
3. `lecturas.ts` consulta al tiro. `propuestas.ts` solo arma la propuesta y la guarda en `oti_acciones`; **la IA nunca ejecuta**.
4. `POST /api/oti/ia/accion` ejecuta con el «sí» (20 min de vigencia, una sola vez, solo quien lo pidió) usando las MISMAS rutas que las pantallas (`acciones.ts`). Se puede deshacer por 24 horas. Queda en `audit_log` (`oti_ia_*`).

## Reglas que no se aflojan
- Negocio, usuario y rol salen de la sesión. La IA ve referencias cortas (C1, K1), nunca ids; teléfonos, correos y RUT se tapan antes de salir (`tapar.ts`).
- Recepción y profesionales no reciben herramientas de plata (lo revisa `scripts/candado-permisos.mjs`). Un profesional solo ve y cambia lo suyo.
- Cancelar, quitar bloqueos y los cambios masivos exigen el botón o escribir «confirmo».
- No cobra, no envía mensajes, no cambia precios ni borra datos. Agendar y mover disparan el correo automático de siempre, y la tarjeta lo dice.

## Costo y tope
Modelo `claude-haiku-5-5` (cambia con `OTI_IA_MODELO`). Tope propio de 5.000.000 tokens al mes por negocio, aparte del agente de WhatsApp; al llegar, Oti sigue con sus reglas. Solo re-booking (super admin) puede hacerlo disponible para otro negocio o cambiar el tope.

## Para agregar una herramienta
Definirla en `herramientas.ts`, escribirla en `lecturas.ts` o en `propuestas.ts` + `acciones.ts` (con su deshacer), y sumar su caso a `scripts/test-oti-ia.ts`. Mantener menos de 20.

## Pruebas
`npx tsx scripts/test-oti-ia.ts` usa las rutas reales, base en memoria y un modelo simulado. **No mide cuánto entiende el modelo real.** Lo que no supo hacer se ve en Configuración › Mensajes y avisos › Oti inteligente.
