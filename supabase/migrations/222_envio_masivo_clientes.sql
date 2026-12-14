-- A quién ya se le mandó un envío masivo (para no repetir). Guarda una huella del teléfono, no el número.
CREATE TABLE IF NOT EXISTS agent_masivo_enviados (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  contact_hash text NOT NULL,
  enviado_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, contact_hash)
);
ALTER TABLE agent_masivo_enviados ENABLE ROW LEVEL SECURITY;
-- Verificación
SELECT count(*) AS enviados FROM agent_masivo_enviados;
