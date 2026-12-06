-- 208: ENVÍO MASIVO por WhatsApp a interesados que aceptaron promociones. Aditiva y re-ejecutable.
-- Guarda cada envío (con cuántos salieron y cuántos fallaron) y la fecha del último mensaje masivo a cada persona.
CREATE TABLE IF NOT EXISTS agent_envios_masivos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plantilla text NOT NULL,
  tema text,
  elegibles integer NOT NULL DEFAULT 0,
  enviados integer NOT NULL DEFAULT 0,
  fallidos integer NOT NULL DEFAULT 0,
  creado timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_envios_masivos_tenant ON agent_envios_masivos (tenant_id, creado DESC);
ALTER TABLE agent_envios_masivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_leads ADD COLUMN IF NOT EXISTS ultimo_envio timestamptz;
ALTER TABLE agent_leads ADD COLUMN IF NOT EXISTS acepta_desde timestamptz;

-- Verificación: debe salir sin error (0 envíos).
SELECT count(*) AS envios FROM agent_envios_masivos;
