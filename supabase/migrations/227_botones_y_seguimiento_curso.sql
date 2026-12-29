-- 227: cuántas veces se toca cada botón del agente, y recordatorio (apagado) a quien pidió información del curso y no siguió.
-- Aditiva y re-ejecutable. Los toques son contadores por día: sin teléfono, nombre ni texto.
CREATE TABLE IF NOT EXISTS public.agent_boton_toques (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  dia date NOT NULL,
  boton text NOT NULL CHECK (boton ~ '^[a-z0-9_]{1,24}$'),
  total integer NOT NULL DEFAULT 0 CHECK (total >= 0),
  PRIMARY KEY (tenant_id, dia, boton)
);
ALTER TABLE public.agent_boton_toques ENABLE ROW LEVEL SECURITY; -- solo el servidor (service key)
REVOKE ALL ON TABLE public.agent_boton_toques FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.agent_boton_toques TO service_role;
CREATE OR REPLACE FUNCTION public.agent_boton_contar(p_tenant uuid, p_dia date, p_boton text)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = public, pg_temp AS $$
  INSERT INTO public.agent_boton_toques (tenant_id, dia, boton, total) VALUES (p_tenant, p_dia, p_boton, 1)
  ON CONFLICT (tenant_id, dia, boton) DO UPDATE SET total = public.agent_boton_toques.total + 1;
$$;
REVOKE ALL ON FUNCTION public.agent_boton_contar(uuid, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_boton_contar(uuid, date, text) TO service_role;
ALTER TABLE public.agent_whatsapp_settings ADD COLUMN IF NOT EXISTS seguimiento_curso boolean NOT NULL DEFAULT false;
ALTER TABLE IF EXISTS public.agent_leads ADD COLUMN IF NOT EXISTS seguimiento_curso_at timestamptz;
-- Verificación: debe salir listo = 4 (3 si el negocio de pruebas no tiene agent_leads) y anon_ejecuta = false.
SELECT (SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tablename = 'agent_boton_toques')
     + (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND (table_name, column_name) IN (('agent_whatsapp_settings','seguimiento_curso'),('agent_leads','seguimiento_curso_at')))
     + (CASE WHEN to_regprocedure('public.agent_boton_contar(uuid,date,text)') IS NULL THEN 0 ELSE 1 END) AS listo,
       has_function_privilege('anon', 'public.agent_boton_contar(uuid,date,text)', 'EXECUTE') AS anon_ejecuta;
