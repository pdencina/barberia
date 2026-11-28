-- «Entender antes de responder»: interruptor por negocio (apagado) y cuántas preguntas seguidas lleva cada contacto.
-- Aditiva y re-ejecutable.
ALTER TABLE agent_whatsapp_settings ADD COLUMN IF NOT EXISTS comprension boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS agent_comprension (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  contact_hash text NOT NULL,
  preguntas int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, contact_hash)
);
ALTER TABLE agent_comprension ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON agent_comprension FROM anon, authenticated;

SELECT to_regclass('public.agent_comprension') IS NOT NULL AS existe;
