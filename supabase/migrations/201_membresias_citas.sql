-- 201: Membresías, citas de socios (uso de sesiones) y aviso para agendar. Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS membership_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES membership_members(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  period_start TIMESTAMPTZ,              -- período pagado al que se descuenta la sesión
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS membership_bookings_appt_uq ON membership_bookings(appointment_id);
CREATE INDEX IF NOT EXISTS membership_bookings_member_idx ON membership_bookings(member_id);
ALTER TABLE membership_bookings ENABLE ROW LEVEL SECURITY;

-- Fecha de la visita por la que ya se mandó el correo para agendar la siguiente (no repetir).
ALTER TABLE membership_members ADD COLUMN IF NOT EXISTS reminder_for_visit DATE;
-- Intentos fallidos de código (freno contra adivinar).
ALTER TABLE membership_members ADD COLUMN IF NOT EXISTS code_failures INTEGER NOT NULL DEFAULT 0;
ALTER TABLE membership_members ADD COLUMN IF NOT EXISTS code_locked_until TIMESTAMPTZ;

-- Verificación: debe salir 1 y 3.
SELECT
  (SELECT count(*) FROM information_schema.tables WHERE table_name = 'membership_bookings') AS tabla_1,
  (SELECT count(*) FROM information_schema.columns WHERE table_name = 'membership_members' AND column_name IN ('reminder_for_visit', 'code_failures', 'code_locked_until')) AS columnas_3;
