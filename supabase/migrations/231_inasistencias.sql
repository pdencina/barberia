-- Inasistencias: aviso al cliente por WhatsApp y bloqueo de reservas en línea si repite. Aditiva y re-ejecutable.
-- no_show_policy_since NULL = apagado. Solo cuentan las inasistencias desde esa fecha (hora de Chile escrita como UTC, igual que las citas).
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS no_show_policy_since timestamptz;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS no_show_unblocked_at timestamptz;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS no_show_notice_at timestamptz;
-- Verificación:
SELECT table_name, column_name FROM information_schema.columns
WHERE column_name IN ('no_show_policy_since','no_show_unblocked_at','no_show_notice_at') ORDER BY 1;
