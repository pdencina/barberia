-- 199: Membresías, ajustes del plan (cantidad por servicio y reglas en un solo campo).
-- Aditiva y re-ejecutable.
ALTER TABLE membership_plan_services ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1;
ALTER TABLE membership_plan_services DROP CONSTRAINT IF EXISTS membership_plan_services_qty_chk;
ALTER TABLE membership_plan_services ADD CONSTRAINT membership_plan_services_qty_chk CHECK (quantity BETWEEN 1 AND 60);
-- settings: tipo (individual/familiar/mixto), personas, rangos de fecha, días y horario, profesionales,
-- cuándo se reserva, política de mover la hora y términos y condiciones.
ALTER TABLE membership_plans ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Verificación: debe salir 2.
SELECT count(*) AS columnas_2 FROM information_schema.columns
WHERE (table_name = 'membership_plan_services' AND column_name = 'quantity') OR (table_name = 'membership_plans' AND column_name = 'settings');
