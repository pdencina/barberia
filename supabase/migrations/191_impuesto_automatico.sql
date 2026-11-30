-- 191: Impuesto automático por venta y abono (retención de honorarios o IVA), configurable por negocio.
-- APAGADO por defecto (columna vacía). Informativo: no cambia ventas, caja ni cobros.
-- Aditiva y re-ejecutable.
ALTER TABLE public.tenant_settings ADD COLUMN IF NOT EXISTS tax_config jsonb;

-- Verificación (debe devolver 1 fila):
-- SELECT column_name FROM information_schema.columns WHERE table_name = 'tenant_settings' AND column_name = 'tax_config';
