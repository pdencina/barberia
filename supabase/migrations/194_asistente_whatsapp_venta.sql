-- Asistente de WhatsApp como adicional de la suscripción a re-booking. Aditiva y re-ejecutable.
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS whatsapp_addon text;            -- 'wa130' | 'wa350' | NULL
ALTER TABLE public.signup_requests ADD COLUMN IF NOT EXISTS whatsapp_addon text;
ALTER TABLE public.promo_redemptions ADD COLUMN IF NOT EXISTS addon_amount integer NOT NULL DEFAULT 0;  -- lo del asistente, sin descuento

-- Verificación (debe devolver 3 filas):
SELECT table_name, column_name FROM information_schema.columns
WHERE (table_name IN ('tenants','signup_requests') AND column_name = 'whatsapp_addon') OR (table_name = 'promo_redemptions' AND column_name = 'addon_amount') ORDER BY 1;
