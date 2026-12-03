-- 205: Campañas de publicidad guardadas por negocio (cada una con su link para medir).
-- Aditiva y re-ejecutable. Lista: [{ "id": "...", "name": "...", "slug": "...", "medium": "paid", "created_at": "..." }]
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS ad_campaigns jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Verificación: debe salir una fila con data_type = jsonb
SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'ad_campaigns';
