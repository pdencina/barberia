-- 224 · Asesoría contable y legal (portal de consultores externos). Aditiva y re-ejecutable. No toca tablas existentes.
-- El consultor NO es parte de ningún negocio: entra con su cuenta y solo ve /asesor (lo que el negocio le envía).
-- Apagada por defecto: advisory_settings.enabled = false y sin negocios de prueba.
-- Horas: starts_at/ends_at son instantes reales (timestamptz), no la "hora de pared" de appointments.

CREATE TABLE IF NOT EXISTS public.advisory_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),            -- una sola fila
  enabled boolean NOT NULL DEFAULT false,                    -- true = todos los negocios la ven
  pilot_tenant_ids uuid[] NOT NULL DEFAULT '{}',             -- negocios que la ven aunque esté apagada
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.advisory_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.advisors (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('contador', 'agente')),
  display_name text NOT NULL,                                -- lo que ve el negocio (nunca el correo ni la consultora)
  active boolean NOT NULL DEFAULT true,
  available boolean NOT NULL DEFAULT true,                   -- "disponible para chat", lo cambia el consultor
  last_seen_at timestamptz,
  meeting_link text,                                         -- sala de videollamada por defecto
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Horario semanal de cada consultor (hora de Chile). weekday: 0 = domingo.
CREATE TABLE IF NOT EXISTS public.advisor_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advisor_id uuid NOT NULL REFERENCES public.advisors(user_id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time text NOT NULL CHECK (start_time ~ '^([01][0-9]|2[0-3]):(00|20|40)$'),
  end_time text NOT NULL CHECK (end_time ~ '^([01][0-9]|2[0-3]):(00|20|40)$'),
  CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS advisor_hours_advisor_idx ON public.advisor_hours (advisor_id);

CREATE TABLE IF NOT EXISTS public.advisor_days_off (
  advisor_id uuid NOT NULL REFERENCES public.advisors(user_id) ON DELETE CASCADE,
  day date NOT NULL,
  PRIMARY KEY (advisor_id, day)
);

-- Una consulta = un hilo de chat, con o sin reunión.
CREATE TABLE IF NOT EXISTS public.advisory_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  topic text NOT NULL,
  status text NOT NULL DEFAULT 'abierta' CHECK (status IN ('abierta', 'cerrada')),
  advisor_id uuid REFERENCES public.advisors(user_id) ON DELETE SET NULL,
  tenant_unread integer NOT NULL DEFAULT 0,
  advisor_unread integer NOT NULL DEFAULT 0,
  last_message text,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  first_reply_at timestamptz,                                -- para medir cuánto tarda la primera respuesta
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS advisory_cases_tenant_idx ON public.advisory_cases (tenant_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS advisory_cases_recent_idx ON public.advisory_cases (last_message_at DESC);

CREATE TABLE IF NOT EXISTS public.advisory_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  case_id uuid NOT NULL REFERENCES public.advisory_cases(id) ON DELETE CASCADE,
  sender text NOT NULL CHECK (sender IN ('negocio', 'asesor', 'sistema')),
  sender_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_name text,
  body text NOT NULL DEFAULT '',
  file_path text,
  file_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS advisory_messages_case_idx ON public.advisory_messages (case_id, id);

CREATE TABLE IF NOT EXISTS public.advisory_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.advisory_cases(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  advisor_id uuid NOT NULL REFERENCES public.advisors(user_id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  mode text NOT NULL CHECK (mode IN ('video', 'telefono')),
  phone text,
  link text,
  intake jsonb NOT NULL DEFAULT '{}'::jsonb,                 -- lo que el negocio cuenta antes de la reunión
  status text NOT NULL DEFAULT 'agendada' CHECK (status IN ('agendada', 'realizada', 'no_asistio', 'cancelada')),
  reminded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at = starts_at + interval '20 minutes'),
  CHECK (mod(extract(epoch FROM starts_at)::bigint, 1200) = 0)   -- grilla de 20 min: el índice único basta para no topar
);
-- Dos negocios no pueden tomar la misma hora del mismo consultor, aunque aprieten a la vez.
CREATE UNIQUE INDEX IF NOT EXISTS advisory_meetings_slot_uq ON public.advisory_meetings (advisor_id, starts_at) WHERE status <> 'cancelada';
CREATE INDEX IF NOT EXISTS advisory_meetings_tenant_idx ON public.advisory_meetings (tenant_id, starts_at DESC);
CREATE INDEX IF NOT EXISTS advisory_meetings_case_idx ON public.advisory_meetings (case_id);

-- Seguimiento privado de los consultores por negocio (el negocio nunca lo ve).
CREATE TABLE IF NOT EXISTS public.advisory_leads (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  stage text NOT NULL DEFAULT 'nuevo' CHECK (stage IN ('nuevo', 'conversando', 'propuesta', 'cliente', 'descartado')),
  notes text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Mensaje + contadores en una sola operación, para no perder "sin leer" si dos escriben a la vez.
CREATE OR REPLACE FUNCTION public.advisory_add_message(
  p_case uuid, p_sender text, p_sender_id uuid, p_sender_name text, p_body text, p_file_path text DEFAULT NULL, p_file_name text DEFAULT NULL
) RETURNS TABLE (message_id bigint, unread_before integer) LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE c advisory_cases%ROWTYPE; v_id bigint;
BEGIN
  SELECT * INTO c FROM advisory_cases WHERE id = p_case FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'case_not_found'; END IF;
  INSERT INTO advisory_messages (case_id, sender, sender_id, sender_name, body, file_path, file_name)
    VALUES (p_case, p_sender, p_sender_id, p_sender_name, p_body, p_file_path, p_file_name) RETURNING id INTO v_id;
  UPDATE advisory_cases SET
    last_message = left(CASE WHEN p_body <> '' THEN p_body ELSE coalesce(p_file_name, '') END, 140),
    last_message_at = now(),
    tenant_unread = CASE WHEN p_sender = 'asesor' THEN c.tenant_unread + 1 ELSE c.tenant_unread END,
    advisor_unread = CASE WHEN p_sender = 'negocio' THEN c.advisor_unread + 1 ELSE c.advisor_unread END,
    first_reply_at = CASE WHEN p_sender = 'asesor' THEN coalesce(c.first_reply_at, now()) ELSE c.first_reply_at END,
    advisor_id = CASE WHEN p_sender = 'asesor' THEN coalesce(c.advisor_id, p_sender_id) ELSE c.advisor_id END,
    status = CASE WHEN p_sender = 'negocio' THEN 'abierta' ELSE c.status END   -- si el negocio vuelve a escribir, se reabre
  WHERE id = p_case;
  RETURN QUERY SELECT v_id, CASE WHEN p_sender = 'asesor' THEN c.tenant_unread ELSE c.advisor_unread END;
END $$;
REVOKE ALL ON FUNCTION public.advisory_add_message(uuid, text, uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advisory_add_message(uuid, text, uuid, text, text, text, text) TO service_role;

-- Solo el servidor lee y escribe: RLS activo, sin políticas y sin permisos para el navegador.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['advisory_settings','advisors','advisor_hours','advisor_days_off','advisory_cases','advisory_messages','advisory_meetings','advisory_leads'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- Archivos adjuntos: bucket PRIVADO, se abren con enlaces firmados de corta duración.
INSERT INTO storage.buckets (id, name, public) VALUES ('advisory-files', 'advisory-files', false) ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';

-- Verificación (debe devolver: 8 tablas con RLS, 0 políticas, apagada = true, bucket_privado = true):
SELECT
  (SELECT count(*) FROM pg_class WHERE relrowsecurity AND relnamespace = 'public'::regnamespace AND (relname LIKE 'advisor%' OR relname LIKE 'advisory%')) AS tablas_con_rls,
  (SELECT count(*) FROM pg_policies WHERE tablename LIKE 'advisor%') AS politicas,
  (SELECT NOT enabled FROM public.advisory_settings) AS apagada,
  (SELECT NOT public FROM storage.buckets WHERE id = 'advisory-files') AS bucket_privado;
