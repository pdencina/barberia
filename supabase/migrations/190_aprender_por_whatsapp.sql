-- El agente le pregunta al dueño por WhatsApp lo que no sabe responder y aprende con su respuesta.
-- Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS agent_aprendizaje (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  numero bigint GENERATED ALWAYS AS IDENTITY,
  tema text NOT NULL,
  ejemplo text,
  pregunta text NOT NULL,
  respuesta text,
  claves jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, numero)
);
ALTER TABLE agent_aprendizaje ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON agent_aprendizaje FROM anon, authenticated;
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS aprender_diario boolean NOT NULL DEFAULT false;
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS aprender_ultimo date;

SELECT to_regclass('public.agent_aprendizaje') IS NOT NULL AS existe;
