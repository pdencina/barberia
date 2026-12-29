-- 226: de qué anuncio de WhatsApp llega cada persona y recordatorio a quien vio horas y no reservó (apagado por defecto).
-- Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS agent_ad_entradas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  telefono text NOT NULL,
  anuncio_id text NOT NULL DEFAULT '',
  tipo text NOT NULL DEFAULT 'ad',
  titular text,
  tema text NOT NULL DEFAULT 'otro',
  llegada timestamptz NOT NULL DEFAULT now(),
  vio_horas timestamptz
);
CREATE INDEX IF NOT EXISTS agent_ad_entradas_tenant ON agent_ad_entradas (tenant_id, llegada DESC);
CREATE INDEX IF NOT EXISTS agent_ad_entradas_tel ON agent_ad_entradas (tenant_id, telefono, llegada DESC);
ALTER TABLE agent_ad_entradas ENABLE ROW LEVEL SECURITY; -- solo el servidor (service key)
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS seguimiento_reservas boolean NOT NULL DEFAULT false;
ALTER TABLE agent_chat_state ADD COLUMN IF NOT EXISTS seguimiento_at timestamptz;
-- Verificación: debe salir 3.
SELECT (SELECT count(*) FROM pg_tables WHERE tablename = 'agent_ad_entradas')
     + (SELECT count(*) FROM information_schema.columns WHERE (table_name, column_name) IN (('agent_whatsapp_settings','seguimiento_reservas'),('agent_chat_state','seguimiento_at'))) AS listo;
