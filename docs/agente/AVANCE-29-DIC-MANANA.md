# Segunda pasada del 29 dic 2026 (rama `claude/agente-pendientes`)
La primera (`claude/agente-ventas`, PR 737) ya está en main y la migración 227 en producción. Aquí se repitieron conversaciones reales (24 al 29 dic) con el código desplegado, sin IA y sin enviar nada, y se arregló lo que cortaba una venta.

## Listo
- **El «2» abría el curso en medio de una reserva** (al elegir servicio u hora escribiendo el número) y se perdía la hora. Pasaba en producción.
- **Precios:** «cuánto vale», «valor» y «precio de» un servicio nunca calzaban en `precio-servicio.ts`.
- **Horas con palabras propias** (`pedido-hora.ts`): «necesito un corte para mañana», «corte y barba hoy en la tarde», «después de las 6», «más tarde», «¿y Pablo o Enzo?», «¿qué horas tiene?», «la segunda», nombre y correo de una vez. Es estricto: una palabra desconocida y sigue el camino de siempre.
- Al pedir una hora ocupada, la más cercana podía quedar escondida; ahora va a la vista.
- **Curso** (`curso-cierre.ts`, WhatsApp e Instagram): «ya, quiero», «está caro», «lo voy a pensar», «con tarjeta», «ya transferí». «Info, precio, formas de pago, malla» ya no recibe los datos del banco.
- **Contador:** Indicadores de WhatsApp > «Lo que escriben sin tocar botones» (usa la tabla de la 227).
- **Otros negocios:** botones sugeridos según el rubro en «Botones» y tono cercano o formal en «Avanzado (IA)».
- Pruebas: `scripts/test-agente-cerrar-ventas.ts`.

## Falta
- **Migración 231** (tono): aplicada en pruebas, falta en producción. Sin ella todo funciona y el selector no aparece.
- Sin respuesta cargada: descuentos del curso, factura, trabajo para barberos («¿necesitan barbero?»), venir dos personas a la vez.
- No probado: WhatsApp real, IA real ni `next build`.
