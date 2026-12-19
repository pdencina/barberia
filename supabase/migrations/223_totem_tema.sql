-- Tema de fiestas del tótem (Navidad, Año nuevo). Aditiva y re-ejecutable. Vacío = tótem normal.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS kiosk_tema text;
ALTER TABLE tenants DROP CONSTRAINT IF EXISTS tenants_kiosk_tema_check;
ALTER TABLE tenants ADD CONSTRAINT tenants_kiosk_tema_check CHECK (kiosk_tema IS NULL OR kiosk_tema IN ('navidad', 'ano_nuevo'));

-- Verificación: debe devolver la columna kiosk_tema.
SELECT column_name FROM information_schema.columns WHERE table_name = 'tenants' AND column_name = 'kiosk_tema';
