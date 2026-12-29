# Avance del 29 dic 2026 (rama `claude/agente-ventas`)
Encargo de Nico: cerrar más ventas (cortes y curso), botones, investigar cómo se conecta el WhatsApp, sección Mensajes y otros negocios. Una rama, un PR.

## Datos reales (Levels, chats del 15 al 29 dic; se conservan pocos días, así que la muestra es chica)
- Embudo desde que existe el contador (incluye pruebas nuestras): 128 veces se ofrecieron horas, 21 eligieron una, 14 reservaron. De las 14 citas del agente: 8 atendidas, 5 anuladas, 1 pendiente.
- Curso: unas 16 personas por WhatsApp y 4 por Instagram. Casi todas reciben el resumen y no vuelven a escribir. Nadie llegó a pedir su cupo por el chat.
- Lo que más escriben, por personas: llegué o estoy afuera (7), voy con atraso (6), hora disponible, cambiar o cancelar, dirección, precios.
- Botones más tocados: Confirmo mi cita 290, Modificar 14, Reservar 12, Cancelo 11, Otras preguntas 7, Valor del curso 5, Información del curso 4. Manicure 1 a 2, Video 1.
- 9 de los 14 «Modificar» llegaron con menos de 3 horas: ya no se puede cambiar solo.

## Listo
- **A. Ventas:** «Reservar mi cupo» cierra el curso en el chat (tarjeta o transferencia) y avisa al equipo; toda respuesta del curso deja el siguiente paso a un toque; «Otro día u hora» tras ver horas; Precios y horarios termina ofreciendo horas; cambiar la hora eligiendo el día con un toque. Recordatorio del curso: una vez por persona, **apagado**.
- **B. Botones:** todos en `src/lib/agente/botones.ts`. «Otras preguntas» muestra Ver, Cambiar o Cancelar mi hora, Ya llegué, Voy con atraso y Cómo llegar. Cancelar siempre pide un segundo toque. Si fallan los botones salen opciones numeradas. Contador en Indicadores de WhatsApp.
- Pruebas: `scripts/test-agente-botones.ts`, `scripts/test-agente-seguimiento-curso.ts`.
- **Migración 227:** probada en pruebas. **En producción falta aplicarla**; sin ella todo funciona, pero no se cuentan los toques ni aparece el interruptor «Recordar curso».

- **Parte 0. Investigación:** `docs/agente/INVESTIGACION-CONECTAR-WHATSAPP.md`.
- **Mensajes:** filtros «Te necesitan», «Conversaciones», «Curso», «Citas» y «Solo confirmaciones» (343 de 457 personas solo habían tocado botones de confirmación y tapaban a las demás); la búsqueda revisa todos los chats (antes solo los últimos 1.000 mensajes); se ven los botones que recibió y tocó el cliente; respuestas guardadas para contestar; «🔥 Quiere su cupo» arriba. Vista en celular y escritorio con datos inventados.
- Dato: de 58 veces que se dijo «lo confirmo con el equipo», 14 tuvieron respuesta escrita desde re-booking (mediana 38 minutos). El resto pudo contestarse desde el celular o no contestarse.
- **Otros negocios:** el menú con curso y manicure, el enlace de Looky, el resumen del curso y los textos con «Estudio Levels» ya no aparecen en otros negocios (antes sí: un salón de uñas habría mandado a sus clientas a Looky). Solo Levels tiene el agente encendido hoy, así que no afectó a nadie. Cada negocio parte con Reservar hora, Precios y horarios y Otras preguntas.
- **Activación guiada:** Preguntas del agente > «Empezar»: qué falta, costo, conversación de prueba con datos y horas reales (no envía, no agenda, no gasta IA), encender o apagar, y resultados del mes. Preguntas sugeridas según el rubro, con [corchetes] para completar.
- Aislamiento: las rutas de `/api/agente` revisadas piden sesión y negocio en el servidor; el ensayo solo consulta horas de profesionales del propio negocio.
- Pruebas: `test-agente-otros-negocios.ts` (barbería sin curso, manicure y kinesiología), `test-agente-activacion.ts`, `test-agente-bandeja.ts`.

## Falta
- (Hecho: PR 737 unido y migración 227 aplicada.) Lo que siguió está en `AVANCE-29-DIC-MANANA.md`.
- (Hecho en `claude/agente-pendientes`: tono por negocio, migración 231.)
- (Hecho en `claude/agente-pendientes`: la pantalla ofrece los botones del rubro.)
- «Conectar WhatsApp» depende de Meta (ver la investigación). Hoy, al conectar, el agente queda encendido de inmediato: conviene que parta apagado, pero el traspaso de chats anteriores necesita la fila encendida.
- El curso parte el 4 de enero de 2027. Al abrir otra fecha hay que cambiar `curso-datos.ts`, `textoResumenCurso()` y el contexto del agente.
- No probado: WhatsApp real, IA real ni `next build`.
