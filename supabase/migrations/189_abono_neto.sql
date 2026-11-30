-- 189: Cuánto llega realmente de cada abono online: Mercado Pago descuenta su comisión antes de depositar.
-- Aditiva y re-ejecutable. Se llena sola preguntándole a Mercado Pago la primera vez que se mira «Mi Billetera».
ALTER TABLE public.booking_deposits ADD COLUMN IF NOT EXISTS net_amount integer;

-- Verificación: debe devolver 1 fila
SELECT column_name FROM information_schema.columns WHERE table_name = 'booking_deposits' AND column_name = 'net_amount';
