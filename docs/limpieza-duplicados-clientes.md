# Limpieza de fichas duplicadas de clientes (PROPUESTA, nada se ejecutó)

**Estado:** solo análisis. No se ha fusionado ni borrado nada. Se ejecuta únicamente con el OK expreso de Nico.

## Qué es un duplicado
Mismo negocio + mismo teléfono (últimos 9 dígitos, sin espacios ni signos) + mismas 3 primeras letras del primer nombre.
El mismo celular con **otro nombre** (hijos, pareja) **no** es duplicado: esas fichas se quedan separadas y solo se cuentan como «ya conocidas» en la medición de publicidad.

## Tamaño (producción, 11 dic 2026)
| Negocio | Grupos | Fichas sobrantes |
|---|---|---|
| fluyesalon | 34 | 36 |
| estudiolevels | 9 | 9 |
| looky-estudio | 2 | 2 |
| enzo | 1 | 1 |

La consulta con el detalle (con teléfono enmascarado) está en `supabase/analisis/duplicados-clientes.sql`.

## Plan de fusión (para cuando haya OK)
Por cada grupo se **conserva la ficha más antigua** y las demás se fusionan en ella:
1. **Respaldo previo** (obligatorio): copiar a tablas `_bak_clientes_dup_YYYYMMDD` las fichas sobrantes y las filas de las tablas que las referencian (abajo). Con eso se puede deshacer todo.
2. **Mover referencias** de la ficha sobrante a la conservada, en una sola transacción: `appointments`, `transactions`, `booking_metrics`, `loyalty_points`, `reviews`, `kiosk_links`, `kiosk_payments`, `membership_members`, `client_notes`, `client_photos`, `client_documents`.
3. **Completar** la ficha conservada con lo que le falte (correo, nombre más completo, consentimiento, origen «¿Cómo nos conociste?» si estaba vacío). Nunca se pisa un dato que ya tenía.
4. **Marcar** la ficha sobrante como fusionada (no se borra de inmediato): se conserva en el respaldo y recién después de 30 días se puede eliminar.
5. **Verificar**: mismas cantidades de citas y ventas antes y después, y cero fichas huérfanas.

## Deshacer (rollback)
Restaurar desde las tablas `_bak_*`: devolver cada `client_id` a su ficha original y reactivar las fichas fusionadas. Se prepara y se prueba primero en `rebooking-pruebas`.

## Prevención (ya incluido en la rama `claude/cliente-realmente-nuevo`)
La búsqueda de la ficha existente ahora compara teléfonos sin espacios ni signos (columna `phone9`, migración 221), también en el tótem. Así dejan de crearse fichas repetidas.
