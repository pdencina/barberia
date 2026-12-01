-- 196: INTERESADOS. Guarda el numero de quien escribe por WhatsApp (por ejemplo desde un anuncio) aunque no reserve,
-- para no perderlo cuando el historial de conversaciones se borra a los 14 dias. Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS agent_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  telefono text NOT NULL,
  primer_mensaje text,
  tema text NOT NULL DEFAULT 'otro',
  mensajes integer NOT NULL DEFAULT 1,
  primera_vez timestamptz NOT NULL DEFAULT now(),
  ultima_vez timestamptz NOT NULL DEFAULT now(),
  estado text NOT NULL DEFAULT 'nuevo',
  acepta_promociones boolean NOT NULL DEFAULT false,
  no_contactar boolean NOT NULL DEFAULT false,
  notas text,
  CONSTRAINT agent_leads_unico UNIQUE (tenant_id, telefono),
  CONSTRAINT agent_leads_estado CHECK (estado IN ('nuevo','contactado','descartado'))
);
CREATE INDEX IF NOT EXISTS agent_leads_tenant ON agent_leads (tenant_id, ultima_vez DESC);
-- Solo el servidor (service key) la usa.
ALTER TABLE agent_leads ENABLE ROW LEVEL SECURITY;

-- Verificacion: debe salir 0 (o la cantidad de interesados ya guardados) sin error.
SELECT count(*) AS interesados FROM agent_leads;
