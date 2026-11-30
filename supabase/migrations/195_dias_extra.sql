-- 195: dias de atencion EXTRA. Abre una fecha puntual para un profesional (ej. un domingo) sin cambiar su horario semanal.
-- Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS barber_extra_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  barber_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT barber_extra_days_horas CHECK (end_time > start_time),
  CONSTRAINT barber_extra_days_unico UNIQUE (barber_id, date)
);
CREATE INDEX IF NOT EXISTS barber_extra_days_tenant ON barber_extra_days (tenant_id, date);
-- Solo el servidor (service key) la usa.
ALTER TABLE barber_extra_days ENABLE ROW LEVEL SECURITY;

-- Verificacion: debe salir 0 (o la cantidad de dias ya abiertos) sin error.
SELECT count(*) AS dias_extra FROM barber_extra_days;
