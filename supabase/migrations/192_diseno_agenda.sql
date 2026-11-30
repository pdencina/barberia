-- Ajustes de toda la plataforma (clave -> valor). Primer uso: «Diseño de agenda» (decoración de la página de reservas).
-- Solo el servidor la lee y escribe (RLS activado sin políticas). Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- Verificación: debe devolver 1 fila con rls = true.
SELECT relname, relrowsecurity AS rls FROM pg_class WHERE oid = 'public.platform_settings'::regclass;
