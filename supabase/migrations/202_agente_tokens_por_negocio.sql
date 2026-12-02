-- 202: tokens de IA por negocio y mes, con tope (≈ USD 1 al mes). Aditiva y re-ejecutable.
CREATE TABLE IF NOT EXISTS agent_ia_tokens (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  mes text NOT NULL,                       -- 'YYYY-MM' hora de Chile
  tokens_entrada bigint NOT NULL DEFAULT 0,
  tokens_salida bigint NOT NULL DEFAULT 0,
  llamadas integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, mes)
);
ALTER TABLE agent_ia_tokens ENABLE ROW LEVEL SECURITY; -- solo el servidor (service key) la usa

ALTER TABLE agent_ai_context ADD COLUMN IF NOT EXISTS limite_tokens_mes integer NOT NULL DEFAULT 500000;

-- Suma atómica (dos mensajes a la vez no se pisan).
CREATE OR REPLACE FUNCTION sumar_tokens_agente(p_tenant uuid, p_mes text, p_entrada bigint, p_salida bigint)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO agent_ia_tokens (tenant_id, mes, tokens_entrada, tokens_salida, llamadas)
  VALUES (p_tenant, p_mes, GREATEST(p_entrada,0), GREATEST(p_salida,0), 1)
  ON CONFLICT (tenant_id, mes) DO UPDATE SET
    tokens_entrada = agent_ia_tokens.tokens_entrada + EXCLUDED.tokens_entrada,
    tokens_salida = agent_ia_tokens.tokens_salida + EXCLUDED.tokens_salida,
    llamadas = agent_ia_tokens.llamadas + 1, updated_at = now();
$$;
REVOKE ALL ON FUNCTION sumar_tokens_agente(uuid, text, bigint, bigint) FROM PUBLIC, anon, authenticated;

-- Verificación
SELECT (SELECT count(*) FROM information_schema.tables WHERE table_name = 'agent_ia_tokens') AS tabla,
       (SELECT count(*) FROM information_schema.columns WHERE table_name = 'agent_ai_context' AND column_name = 'limite_tokens_mes') AS columna;
