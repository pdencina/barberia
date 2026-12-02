# Propuestas de integración (rama `claude/propuestas-de-integracion`, 2 dic. 2026)

Base: `claude/continuidad-historial`. No toca `main`. Todo viene **apagado por defecto** (variable de entorno en Vercel); se integra de a una.

| # | Propuesta | Interruptor | Archivos | Prueba |
|---|---|---|---|---|
| 1 | Caché de prompt (contexto cacheable) | `AGENTE_IA_CACHE=1` | `ia-cache.ts`, `ia-respuesta.ts`, `webhook/route.ts` | `test-agente-ia-cache.ts` |
| 2 | Registro de uso de IA (tokens, % caché) en logs | `AGENTE_IA_USO_LOG=1` | `ia-cache.ts`, `webhook/route.ts` | ídem |
| 3 | Varias preguntas en un mensaje | `AGENTE_MULTI_PREGUNTA=1` | `multi-pregunta.ts`, `whatsapp-webhook.ts` | `test-agente-multi-pregunta.ts` |
| 4 | Fallas reales a casos de prueba (anonimizados) | sin interruptor (solo librería) | `casos-reales.ts` | `test-agente-casos-reales.ts` |
| 5 | Resumen de traspaso en el aviso al dueño | `AGENTE_RESUMEN_TRASPASO=1` | `traspaso-resumen.ts`, `consultas.ts`, `webhook/route.ts` | `test-agente-traspaso-resumen.ts` |
| 6 | Seguimiento a interesados de anuncios | **solo diseño** | este archivo | — |

## Orden sugerido para integrar
1 y 2 juntas (activar 2 primero un día para ver el consumo; luego 1 y comparar el % de acierto del caché). Después 3, luego 5. La 4 se usa a mano.

## Qué NO está probado
Nada con la IA ni WhatsApp reales. Antes de confiar en 1: confirmar el mínimo de tokens cacheables de Haiku 5.5 en la documentación de Anthropic (bajo el mínimo no da error, solo no cachea; por eso el log de la 2 muestra el acierto). La 3 responde solo si TODAS las partes tienen respuesta; si no, queda el flujo de antes (una parte sin respuesta no se deriva sola todavía). La 4 aún no está conectada a «Aprender de esta respuesta» ni a una pantalla; falta un script que lea los casos guardados.

## 6. Seguimiento a interesados de anuncios (diseño, no construido)
- Dónde: `agent_interesados` ya guarda tema y origen sin límite de 14 días.
- Regla: dentro de 24 h del último mensaje del cliente se puede escribir libre; fuera, **solo plantilla aprobada por Meta**. Máximo **2** seguimientos por interesado, separados ≥ 24 h; parar si responde, pide baja o `do_not_contact`.
- Interruptor por negocio (nueva columna aditiva), apagado por defecto, con modo «ensayo» que solo lista a quién se escribiría.
- Antes de construir, Nico decide: (a) texto de la plantilla, (b) consentimiento y aviso (Ley 21.719), (c) precios vigentes de Meta (el cobro de la ventana cambió el 1 oct. 2026 según un proveedor; verificar en la página oficial).
