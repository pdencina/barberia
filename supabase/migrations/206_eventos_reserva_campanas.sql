-- 206: Comportamiento de las visitas que llegan a la página de reservas desde una campaña (anónimo).
-- Solo visitas con utm_* o fbclid. Nunca IP, nombre, correo ni teléfono. Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS public.booking_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  visit_id text NOT NULL,
  campaign text,
  campaign_id text,
  medium text,
  type text NOT NULL,      -- view | step | click | time
  label text,              -- paso o texto del botón
  value integer,           -- segundos (type = time)
  device text, os text, browser text, city text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_events_tenant_created_idx ON public.booking_events (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS booking_events_tenant_campaign_idx ON public.booking_events (tenant_id, campaign);
ALTER TABLE public.booking_events ENABLE ROW LEVEL SECURITY; -- sin políticas: solo el servidor (service key) lee y escribe

-- Verificación: debe salir booking_events
SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'booking_events';
