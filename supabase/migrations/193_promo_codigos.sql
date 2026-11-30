-- Códigos de promoción de la suscripción a re-booking (influencers). Quién usó cada código y cómo van sus beneficios.
-- Solo el servidor lee y escribe. Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS public.promo_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signup_id uuid NOT NULL UNIQUE REFERENCES public.signup_requests(id) ON DELETE CASCADE,
  code text NOT NULL,
  plan text NOT NULL,
  full_amount integer NOT NULL,       -- precio mensual normal (CLP, IVA incluido)
  discount_amount integer NOT NULL,   -- lo que se cobra mientras dura la promoción
  preapproval_id text,                -- suscripción de Mercado Pago a la que está atada
  free_payment_id text,               -- cobro del mes gratis (se reembolsa)
  free_refunded_at timestamptz,
  ended_at timestamptz,               -- cuando se volvió al precio normal
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS promo_redemptions_preapproval_idx ON public.promo_redemptions (preapproval_id);
ALTER TABLE public.promo_redemptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.promo_redemptions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.promo_redemptions TO service_role;

-- Verificación: debe devolver 1 fila con rls = true.
SELECT relname, relrowsecurity AS rls FROM pg_class WHERE oid = 'public.promo_redemptions'::regclass;
