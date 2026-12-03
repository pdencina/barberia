-- 207: Conciliación con Mercado Pago. Guarda solo las decisiones sobre pagos de Mercado Pago que no
-- tenían venta: "ignorado" (no era una venta, p. ej. una transferencia personal) o "registrado"
-- (se creó la venta). Los pagos en sí se leen en vivo desde Mercado Pago. Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS mp_conciliacion_marcas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  mp_payment_id text NOT NULL,
  accion text NOT NULL CHECK (accion IN ('ignorado', 'registrado')),
  transaction_id uuid REFERENCES transactions(id) ON DELETE SET NULL,
  monto integer,
  nota text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, mp_payment_id)
);
ALTER TABLE mp_conciliacion_marcas ENABLE ROW LEVEL SECURITY;

-- Verificación
SELECT count(*) AS filas FROM mp_conciliacion_marcas;
