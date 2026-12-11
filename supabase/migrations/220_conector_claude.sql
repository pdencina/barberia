-- 220: conector MCP para Claude / Duet (OAuth con PKCE). Aditiva y re-ejecutable.
-- Tablas con RLS activada y SIN politicas: solo el servidor (llave de servicio) accede.
--  * mcp_clients: aplicaciones registradas (registro dinamico).
--  * mcp_auth_codes: codigos de autorizacion de un solo uso (10 min).
--  * mcp_tokens: tokens de acceso (1 h) y de renovacion (30 dias), guardados solo como huella SHA-256.
CREATE TABLE IF NOT EXISTS mcp_clients (
  client_id     text PRIMARY KEY,
  client_name   text,
  redirect_uris text[] NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mcp_auth_codes (
  code_hash      text PRIMARY KEY,
  client_id      text NOT NULL,
  user_id        uuid NOT NULL,
  tenant_id      uuid NOT NULL,
  redirect_uri   text NOT NULL,
  code_challenge text NOT NULL,
  expires_at     timestamptz NOT NULL,
  used_at        timestamptz
);
CREATE TABLE IF NOT EXISTS mcp_tokens (
  token_hash   text PRIMARY KEY,
  kind         text NOT NULL CHECK (kind IN ('access','refresh')),
  client_id    text NOT NULL,
  user_id      uuid NOT NULL,
  tenant_id    uuid NOT NULL,
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  last_used_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mcp_tokens_user ON mcp_tokens(user_id, kind);
ALTER TABLE mcp_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE mcp_auth_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE mcp_tokens ENABLE ROW LEVEL SECURITY;
-- Verificacion: debe devolver 3 filas.
SELECT table_name FROM information_schema.tables WHERE table_name IN ('mcp_clients','mcp_auth_codes','mcp_tokens') ORDER BY 1;
