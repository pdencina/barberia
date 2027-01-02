-- Porcentaje de comision con fecha de inicio. Aditiva y re-ejecutable.
-- Si un profesional no tiene filas aqui, se usa profiles.commission_rate como siempre.
CREATE TABLE IF NOT EXISTS commission_rate_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  barber_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  effective_from date NOT NULL,
  rate numeric(5,2) NOT NULL CHECK (rate >= 0 AND rate <= 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barber_id, effective_from)
);
-- Solo el servidor (service role) la lee y escribe.
ALTER TABLE commission_rate_steps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON commission_rate_steps FROM anon, authenticated;

-- Verificacion
SELECT to_regclass('public.commission_rate_steps') AS tabla;
